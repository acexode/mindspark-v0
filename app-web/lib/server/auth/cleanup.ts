import { lt } from "drizzle-orm";
import { storeMode } from "@/lib/server/db/config";
import { getDb } from "@/lib/server/db/client";
import { authRateLimits, authSessions, authVerifications } from "@/lib/server/db/schema";
import { sweepSignInAttempts } from "./attempt-store";
import { sweepLockouts } from "./lockout-store";

/**
 * Deletes sign-in records that can no longer matter, so the tables do not grow for ever:
 * - `auth_sessions` and `auth_verifications` past their expiry (Better Auth ignores them but never deletes them);
 * - `auth_rate_limits` rows untouched for an hour (the longest window is a minute);
 * - lockouts whose lock is over or whose window ran out (`auth_lockouts`, or the in-memory map in file mode);
 * - per-address sign-in counts (attempt-store.ts): rows in `auth_rate_limits` too, or the in-memory map in file mode.
 *
 * File mode keeps no sessions (the profile cookie is the session), so there only the in-memory counts are swept.
 * Run at most once an hour per server process, from sign-in and sign-up: cheap, needs no scheduler, and a hosted
 * deployment with several instances just sweeps a little more often.
 */
export const SWEEP_EVERY_MS = 60 * 60_000;
const RATE_LIMIT_ROW_TTL_MS = 60 * 60_000;

export interface SweepCounts {
  sessions: number;
  verifications: number;
  rateLimits: number;
  lockouts: number;
}

export async function sweepAuthRecords(now = Date.now()): Promise<SweepCounts> {
  const lockouts = await sweepLockouts(now);
  const attempts = await sweepSignInAttempts(now);
  if (storeMode() !== "db") return { sessions: 0, verifications: 0, rateLimits: attempts, lockouts };
  const db = await getDb();
  const at = new Date(now);
  const sessions = await db.delete(authSessions).where(lt(authSessions.expiresAt, at)).returning({ id: authSessions.id });
  const verifications = await db
    .delete(authVerifications)
    .where(lt(authVerifications.expiresAt, at))
    .returning({ id: authVerifications.id });
  const rateLimits = await db
    .delete(authRateLimits)
    .where(lt(authRateLimits.lastRequest, now - RATE_LIMIT_ROW_TTL_MS))
    .returning({ id: authRateLimits.id });
  return { sessions: sessions.length, verifications: verifications.length, rateLimits: rateLimits.length, lockouts };
}

const stateKey = Symbol.for("mindspark.authSweep");
type GlobalWithSweep = typeof globalThis & { [stateKey]?: { lastRun: number } };

/** Sweeps if the last sweep in this process was over an hour ago. Never throws: a failed sweep must not stop a sign-in. */
export async function maybeSweepAuthRecords(now = Date.now()): Promise<void> {
  const state = ((globalThis as GlobalWithSweep)[stateKey] ??= { lastRun: 0 });
  if (now - state.lastRun < SWEEP_EVERY_MS) return;
  state.lastRun = now; // claimed before the work, so concurrent sign-ins do not all sweep
  try {
    await sweepAuthRecords(now);
  } catch (error) {
    console.error("[auth] sweeping expired sign-in records failed:", error instanceof Error ? error.message : String(error));
  }
}

/** For tests: makes the next maybeSweepAuthRecords() run. */
export function resetSweepClock(): void {
  (globalThis as GlobalWithSweep)[stateKey] = { lastRun: 0 };
}

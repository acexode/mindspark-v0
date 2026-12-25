import { and, sql } from "drizzle-orm";
import { consumeAttempt, isExpired, SIGN_IN_PER_NAME, signInAttemptKey, type RateRule, type RateState } from "@/lib/domain/auth/rate-limit";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb, type Db } from "@/lib/server/db/client";
import { authRateLimits } from "@/lib/server/db/schema";

/**
 * Counts sign-in attempts per address + name (lib/domain/auth/rate-limit.ts). File mode keeps them in memory; database
 * mode shares Better Auth's `auth_rate_limits` table, under keys starting `mindspark:` that cannot clash with its own
 * (`<ip>|<path>`), so every instance sees one count and the hourly sweep covers both. `last_request` holds the window
 * start here. The window must not be longer than Better Auth's (a minute): it prunes rows older than that itself.
 */
interface AttemptRepo {
  consume(key: string, rule: RateRule, now: number): Promise<boolean>;
  sweep(rule: RateRule, now: number): Promise<number>;
  /** Forgets every address's count for one name (deleting the account it belongs to). */
  forgetName(nameKey: string): Promise<void>;
}

/** Keys are `signInAttemptKey(ip, nameKey)`: a fixed prefix, the address, then `|` and the name. */
const KEY_PREFIX = signInAttemptKey("", "").slice(0, -1);
const endsWithName = (key: string, nameKey: string) => key.startsWith(KEY_PREFIX) && key.endsWith(`|${nameKey}`);

const memoryKey = Symbol.for("mindspark.signInAttempts");
type GlobalWithAttempts = typeof globalThis & { [memoryKey]?: Map<string, RateState> };

function createMemoryAttemptRepo(): AttemptRepo {
  const map = ((globalThis as GlobalWithAttempts)[memoryKey] ??= new Map());
  return {
    consume: async (key, rule, now) => {
      const { next, allowed } = consumeAttempt(map.get(key) ?? null, rule, now);
      map.set(key, next);
      return allowed;
    },
    sweep: async (rule, now) => {
      let removed = 0;
      for (const [key, state] of map) if (isExpired(state, rule, now)) removed += Number(map.delete(key));
      return removed;
    },
    forgetName: async (nameKey) => {
      for (const key of map.keys()) if (endsWithName(key, nameKey)) map.delete(key);
    },
  };
}

function createDbAttemptRepo(db: () => Promise<Db>): AttemptRepo {
  return {
    // One statement, so two instances counting at once cannot both read a stale count.
    consume: async (key, rule, now) => {
      const expired = sql`${authRateLimits.lastRequest} <= ${now - rule.windowMs}`;
      const [row] = await (await db())
        .insert(authRateLimits)
        .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
        .onConflictDoUpdate({
          target: authRateLimits.key,
          set: {
            count: sql`CASE WHEN ${expired} THEN 1 ELSE ${authRateLimits.count} + 1 END`,
            lastRequest: sql`CASE WHEN ${expired} THEN ${now} ELSE ${authRateLimits.lastRequest} END`,
          },
        })
        .returning({ count: authRateLimits.count });
      return (row?.count ?? 1) <= rule.max;
    },
    // The database rows go with the hourly sweep of auth_rate_limits (cleanup.ts).
    sweep: async () => 0,
    // Compared as text, not with LIKE: usernames may hold "_", which LIKE reads as a wildcard.
    forgetName: async (nameKey) => {
      const suffix = `|${nameKey}`;
      await (await db())
        .delete(authRateLimits)
        .where(and(sql`left(${authRateLimits.key}, ${KEY_PREFIX.length}) = ${KEY_PREFIX}`, sql`right(${authRateLimits.key}, ${suffix.length}) = ${suffix}`));
    },
  };
}

const repo = byMode({ file: createMemoryAttemptRepo, db: () => createDbAttemptRepo(getDb) });

/** Counts one sign-in attempt; false when this address has tried this name too often in the last minute. */
export function allowSignInAttempt(key: string, now = Date.now()): Promise<boolean> {
  return repo().consume(key, SIGN_IN_PER_NAME, now);
}

/**
 * Counts one request of another kind against its own limit. `key` names the kind and who is asking, never a profile id
 * itself. The window must be a minute, like the rest of the table (above).
 */
export function allowRequest(key: string, max: number, now = Date.now()): Promise<boolean> {
  return repo().consume(`mindspark:${key}`, { windowMs: SIGN_IN_PER_NAME.windowMs, max }, now);
}

export function sweepSignInAttempts(now = Date.now()): Promise<number> {
  return repo().sweep(SIGN_IN_PER_NAME, now);
}

/** Forgets this name's sign-in counts from every address. */
export function forgetSignInAttempts(nameKey: string): Promise<void> {
  return repo().forgetName(nameKey);
}

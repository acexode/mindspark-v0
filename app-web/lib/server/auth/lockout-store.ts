import { eq } from "drizzle-orm";
import { afterFailure, isLocked, type LockoutState } from "@/lib/domain/auth/lockout";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb, type Db } from "@/lib/server/db/client";
import { authLockouts } from "@/lib/server/db/schema";

/**
 * Where failed sign-ins are counted. File mode (one local server) keeps them in memory, as before; database mode keeps
 * them in `auth_lockouts`, so every hosted instance sees the same count and a restart does not unlock anyone.
 */
interface LockoutRepo {
  get(key: string): Promise<LockoutState | null>;
  put(key: string, state: LockoutState): Promise<void>;
  clear(key: string): Promise<void>;
}

const memoryKey = Symbol.for("mindspark.lockouts");
type GlobalWithLockouts = typeof globalThis & { [memoryKey]?: Map<string, LockoutState> };

function createMemoryLockoutRepo(): LockoutRepo {
  const holder = globalThis as GlobalWithLockouts;
  const map = (holder[memoryKey] ??= new Map());
  return {
    get: async (key) => map.get(key) ?? null,
    put: async (key, state) => void map.set(key, state),
    clear: async (key) => void map.delete(key),
  };
}

function createDbLockoutRepo(db: () => Promise<Db>): LockoutRepo {
  return {
    get: async (key) => {
      const [row] = await (await db()).select().from(authLockouts).where(eq(authLockouts.key, key));
      if (!row) return null;
      return { failures: row.failures, firstFailureAt: row.firstFailureAt.getTime(), lockedUntil: row.lockedUntil?.getTime() ?? null };
    },
    put: async (key, state) => {
      const values = {
        failures: state.failures,
        firstFailureAt: new Date(state.firstFailureAt),
        lockedUntil: state.lockedUntil === null ? null : new Date(state.lockedUntil),
      };
      await (await db()).insert(authLockouts).values({ key, ...values }).onConflictDoUpdate({ target: authLockouts.key, set: values });
    },
    clear: async (key) => {
      await (await db()).delete(authLockouts).where(eq(authLockouts.key, key));
    },
  };
}

const repo = byMode({ file: createMemoryLockoutRepo, db: () => createDbLockoutRepo(getDb) });

export async function lockedOut(key: string, now = Date.now()): Promise<boolean> {
  return isLocked(await repo().get(key), now);
}

export async function recordFailedSignIn(key: string, now = Date.now()): Promise<void> {
  await repo().put(key, afterFailure(await repo().get(key), now));
}

export async function clearFailedSignIns(key: string): Promise<void> {
  await repo().clear(key);
}

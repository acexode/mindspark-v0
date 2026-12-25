import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { dbTarget, migrationsDir, type DbTarget } from "./config";
import { schema, type Schema } from "./schema";

/**
 * The database handle every DB-backed store uses. Typed as the common Postgres base so a store cannot use
 * anything that works on Neon but not on PGlite (or the other way round).
 */
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

export interface DbHandle {
  db: Db;
  driver: DbTarget["driver"];
  close: () => Promise<void>;
  /** PGlite only: the whole folder as one tar, as it stands between two queries, for a safety copy (lib/server/hub/copies). */
  dump?: () => Promise<Uint8Array>;
}

/**
 * Opens PGlite in a folder (created if missing) and applies the checked-in migrations. PGlite is one process
 * per folder: never point two running servers at the same `MINDSPARK_DB_DIR`.
 */
export async function openPglite(dir: string, options: { migrate?: boolean; from?: Uint8Array } = {}): Promise<DbHandle> {
  mkdirSync(dir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  // `from`: a dump to fill a new folder with, instead of an empty database.
  const client = await PGlite.create(dir, options.from ? { loadDataDir: new Blob([options.from as Uint8Array<ArrayBuffer>]) } : {});
  const db = drizzle(client, { schema });
  if (options.migrate !== false) {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db, { migrationsFolder: migrationsDir() });
  }
  return { db, driver: "pglite", close: () => client.close(), dump: async () => new Uint8Array(await (await client.dumpDataDir("none")).arrayBuffer()) };
}

/**
 * Opens Neon over its WebSocket pool driver, which (unlike the HTTP driver) supports the transactions the
 * stores use. Migrations are not applied here: hosted deploys run `npm run db:migrate` once per release.
 */
export async function openNeon(url: string): Promise<DbHandle> {
  const { Pool } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  return { db, driver: "neon", close: () => pool.end() };
}

export function openDb(target: DbTarget = dbTarget()): Promise<DbHandle> {
  return target.driver === "neon" ? openNeon(target.url) : openPglite(target.dir);
}

/**
 * One handle per server process, kept on globalThis so Next's dev reloads do not open the PGlite folder twice
 * (a second instance on the same folder would corrupt it).
 */
const globalKey = Symbol.for("mindspark.db");
type GlobalWithDb = typeof globalThis & { [globalKey]?: Promise<DbHandle> };

/**
 * The transaction a piece of work runs in, if any (see `inTransaction`). Kept on globalThis like the handle, so a dev
 * reload cannot leave two scopes that disagree.
 */
const scopeKey = Symbol.for("mindspark.db.tx");
type GlobalWithScope = typeof globalThis & { [scopeKey]?: AsyncLocalStorage<Db> };
function txScope(): AsyncLocalStorage<Db> {
  const holder = globalThis as GlobalWithScope;
  holder[scopeKey] ??= new AsyncLocalStorage<Db>();
  return holder[scopeKey];
}

/**
 * The database for this piece of work: inside `inTransaction`, the open transaction (so every store a restore or a
 * locked update touches joins it, and PGlite, which runs one transaction at a time, never waits on itself);
 * otherwise the process's shared handle.
 */
export function getDb(): Promise<Db> {
  const tx = txScope().getStore();
  if (tx) return Promise.resolve(tx);
  return sharedDb();
}

/**
 * Runs `fn` in one database transaction: every store call inside it (they all go through `getDb`) commits together or
 * not at all. Nested calls become savepoints of the outer transaction. Everything `fn` starts must be awaited inside
 * it; work left running after it returns would find the transaction closed.
 */
export async function inTransaction<T>(fn: () => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction((tx) => txScope().run(tx as unknown as Db, fn));
}

function sharedDb(): Promise<Db> {
  return sharedHandle().then((handle) => handle.db);
}

/** The process's own handle, for the few things that are about the database itself and not what is in it. */
export function sharedHandle(): Promise<DbHandle> {
  const holder = globalThis as GlobalWithDb;
  if (!holder[globalKey]) {
    holder[globalKey] = openDb().catch((error: unknown) => {
      delete holder[globalKey];
      throw error;
    });
  }
  return holder[globalKey];
}

/** For scripts and tests: closes the shared handle if one was opened. */
export async function closeDb(): Promise<void> {
  const holder = globalThis as GlobalWithDb;
  const pending = holder[globalKey];
  delete holder[globalKey];
  if (pending) await (await pending).close();
}

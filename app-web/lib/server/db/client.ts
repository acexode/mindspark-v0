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
}

/**
 * Opens PGlite in a folder (created if missing) and applies the checked-in migrations. PGlite is one process
 * per folder: never point two running servers at the same `MINDSPARK_DB_DIR`.
 */
export async function openPglite(dir: string, options: { migrate?: boolean } = {}): Promise<DbHandle> {
  mkdirSync(dir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const client = await PGlite.create(dir);
  const db = drizzle(client, { schema });
  if (options.migrate !== false) {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db, { migrationsFolder: migrationsDir() });
  }
  return { db, driver: "pglite", close: () => client.close() };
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

export function getDb(): Promise<Db> {
  const holder = globalThis as GlobalWithDb;
  if (!holder[globalKey]) {
    holder[globalKey] = openDb().catch((error: unknown) => {
      delete holder[globalKey];
      throw error;
    });
  }
  return holder[globalKey].then((handle) => handle.db);
}

/** For scripts and tests: closes the shared handle if one was opened. */
export async function closeDb(): Promise<void> {
  const holder = globalThis as GlobalWithDb;
  const pending = holder[globalKey];
  delete holder[globalKey];
  if (pending) await (await pending).close();
}

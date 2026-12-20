import path from "node:path";

/**
 * Which storage the app uses, chosen by environment so pages and features never know:
 * - `MINDSPARK_STORE=file` (default): JSON files in `.dev-data/`, as before.
 * - `MINDSPARK_STORE=db`: Postgres. With `DATABASE_URL` set it is Neon (hosted); without it, PGlite in
 *   `MINDSPARK_DB_DIR` (default `.dev-data/db`), for a school hub or a desktop install.
 */
export type StoreMode = "file" | "db";

export function storeMode(): StoreMode {
  const value = (process.env.MINDSPARK_STORE ?? "file").trim().toLowerCase();
  if (value === "file" || value === "") return "file";
  if (value === "db") return "db";
  throw new Error(`MINDSPARK_STORE must be "file" or "db", not "${value}".`);
}

/** Where the file stores keep their JSON. `MINDSPARK_DATA_DIR` lets tests and tools point elsewhere. */
export function fileDataDir(): string {
  return process.env.MINDSPARK_DATA_DIR ?? path.join(process.cwd(), ".dev-data");
}

export type DbTarget = { driver: "neon"; url: string } | { driver: "pglite"; dir: string };

export function dbTarget(): DbTarget {
  const url = process.env.DATABASE_URL?.trim();
  if (url) return { driver: "neon", url };
  const dir = process.env.MINDSPARK_DB_DIR?.trim() || path.join(fileDataDir(), "db");
  return { driver: "pglite", dir: path.resolve(dir) };
}

/** The checked-in migrations, applied on start for PGlite and by `npm run db:migrate` for Neon. */
export function migrationsDir(): string {
  return path.join(process.cwd(), "lib", "server", "db", "migrations");
}

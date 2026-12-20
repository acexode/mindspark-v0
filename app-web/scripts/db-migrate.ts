/**
 * Applies the checked-in migrations (lib/server/db/migrations) to the configured database.
 *
 *   DATABASE_URL=postgres://... npm run db:migrate   # hosted (Neon): run once per release, before the new code serves
 *   npm run db:migrate                               # PGlite at MINDSPARK_DB_DIR (it also migrates itself on start)
 */
import { openPglite } from "../lib/server/db/client";
import { dbTarget, migrationsDir } from "../lib/server/db/config";

async function main(): Promise<void> {
  const target = dbTarget();
  const started = Date.now();
  if (target.driver === "pglite") {
    const handle = await openPglite(target.dir);
    await handle.close();
    console.log(`PGlite at ${target.dir} is up to date (${Date.now() - started} ms).`);
    return;
  }
  const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const { Pool } = await import("@neondatabase/serverless");
  const pool = new Pool({ connectionString: target.url });
  try {
    await migrate(drizzle(pool), { migrationsFolder: migrationsDir() });
  } finally {
    await pool.end();
  }
  console.log(`Postgres at DATABASE_URL is up to date (${Date.now() - started} ms).`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

import { defineConfig } from "drizzle-kit";

/**
 * Migrations are generated from lib/server/db/schema.ts (`npm run db:generate`) and checked in. They are plain
 * Postgres, so the same files run on Neon (hosted) and on PGlite (school hub, desktop).
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/server/db/schema.ts",
  out: "./lib/server/db/migrations",
  strict: true,
});

/**
 * Neon readiness check: runs the real sign-in, profile, tutor-key and exam code against a database, then deletes
 * everything it made. See docs/hosting-checklist.md §5.
 *
 *   npm run db:smoke                                   # a fresh PGlite folder (local rehearsal; nothing kept)
 *   DATABASE_URL=… npm run db:smoke                    # a Neon test branch whose database or role name says so
 *   DATABASE_URL=… npm run db:smoke -- --i-know-this-is-not-production
 *
 * With DATABASE_URL it also needs BETTER_AUTH_SECRET and MINDSPARK_SECRET_KEY, as the app does. The checks themselves
 * are in scripts/smoke/db.smoke.ts; they run under Vitest because sign-in reads cookies and headers through
 * next/headers, which only exists inside a request, and Vitest can stand in for one.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { decideSmokeTarget } from "./lib/smoke-guard";

function main(): number {
  const decision = decideSmokeTarget(process.env.DATABASE_URL, process.argv.slice(2));
  if (!decision.ok) {
    console.error(`db:smoke refused. ${decision.reason}`);
    return 2;
  }

  const env: NodeJS.ProcessEnv = { ...process.env, MINDSPARK_STORE: "db" };
  let scratch: string | null = null;
  if (decision.target.driver === "pglite") {
    // Never the real .dev-data: a folder of its own, removed afterwards.
    scratch = mkdtempSync(path.join(tmpdir(), "mindspark-smoke-"));
    env.MINDSPARK_DATA_DIR = scratch;
    env.MINDSPARK_DB_DIR = path.join(scratch, "db");
    delete env.DATABASE_URL;
    console.log(`db:smoke against a fresh PGlite folder (${scratch})`);
  } else {
    const missing = ["BETTER_AUTH_SECRET", "MINDSPARK_SECRET_KEY"].filter((name) => !process.env[name]?.trim());
    if (missing.length > 0) {
      console.error(`db:smoke needs ${missing.join(" and ")} set, as the hosted app does.`);
      return 2;
    }
    const { database, role, host } = decision.target;
    console.log(`db:smoke against database "${database}" as "${role}" on ${host}`);
  }

  try {
    const vitest = path.join(process.cwd(), "node_modules", "vitest", "vitest.mjs");
    const run = spawnSync(process.execPath, [vitest, "run", "--config", "scripts/smoke/vitest.config.ts"], { stdio: "inherit", env });
    return run.status ?? 1;
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
}

process.exitCode = main();

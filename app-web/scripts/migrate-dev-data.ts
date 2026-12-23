/**
 * Copies `.dev-data` JSON (profiles, accounts, tutor keys, mock sessions, materials, vivas, boards, and teachers with
 * their classes and tests) into the database.
 *
 *   npm run db:import-dev                     # into PGlite at MINDSPARK_DB_DIR (default .dev-data/db)
 *   npm run db:import-dev -- --dry-run        # count only, write nothing
 *   npm run db:import-dev -- --from <folder>  # another data folder (default .dev-data or MINDSPARK_DATA_DIR)
 *   npm run db:import-dev -- --overwrite      # replace profiles and keys already in the database
 *
 * With DATABASE_URL set it writes to that Postgres (Neon) instead; run `npm run db:migrate` there first.
 * Safe to run more than once. It never deletes or changes the JSON files.
 */
import path from "node:path";
import { openDb } from "../lib/server/db/client";
import { dbTarget, fileDataDir } from "../lib/server/db/config";
import { importDevData, type ImportReport } from "../lib/server/db/import-dev-data";

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index === -1 ? undefined : process.argv[index + 1];
}

function printReport(report: ImportReport, dryRun: boolean): void {
  const verb = dryRun ? "would import" : "imported";
  console.log(`\n${"".padEnd(14)}${"found".padStart(7)}${verb.padStart(14)}${"skipped".padStart(9)}`);
  for (const [name, count] of Object.entries(report)) {
    console.log(`${name.padEnd(14)}${String(count.found).padStart(7)}${String(count.imported).padStart(14)}${String(count.skipped).padStart(9)}`);
  }
  console.log("\nSkipped rows were already in the database. The JSON files were not changed.");
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const overwrite = process.argv.includes("--overwrite");
  const sourceDir = path.resolve(argValue("--from") ?? fileDataDir());
  const target = dbTarget();
  console.log(`From ${sourceDir}`);
  console.log(`Into ${target.driver === "neon" ? "Postgres at DATABASE_URL" : `PGlite at ${target.dir}`}${dryRun ? " (dry run: nothing is written)" : ""}`);

  const handle = await openDb(target);
  try {
    printReport(await importDevData({ sourceDir, db: handle.db, dryRun, overwrite }), dryRun);
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

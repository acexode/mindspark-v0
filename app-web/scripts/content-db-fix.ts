#!/usr/bin/env tsx
/**
 * Makes the corrections in content/db-fixes/ in a copy of the undergraduate course database. Safe to run again.
 *
 *   npm run content:db:fix              make them in CONTENT_DB_PATH, or data/content.db
 *   npm run content:db:fix -- --check   only say what is missing (exit code 1 if anything is)
 *   npm run content:db:fix -- --db "D:\somewhere\content.db"
 */
import path from "node:path";
import { dbPath, openContentDb } from "../lib/content/db";
import { applyFixes, readFixFiles } from "./lib/db-fixes";

function main(argv: string[]): void {
  const at = argv.indexOf("--db");
  const file = at >= 0 ? path.resolve(argv[at + 1] ?? "") : dbPath();
  const dryRun = argv.includes("--check");
  const db = openContentDb(file);
  if (!db) throw new Error(`No course database at ${file}. Restore one first (SETUP.md, step 5).`);
  const fixes = readFixFiles(path.join(process.cwd(), "content", "db-fixes"));
  const report = applyFixes(db, fixes, { dryRun });
  db.close();
  console.log(`${file}\n${report.applied} ${dryRun ? "corrections missing" : "corrections made"}, ${report.already} already there.`);
  if (report.absent) console.log(`${report.absent} are for units this copy does not hold.`);
  if (report.conflicts.length) {
    console.log(`${report.conflicts.length} left alone, because the words there have changed since:`);
    for (const line of report.conflicts.slice(0, 20)) console.log(`  ${line}`);
  }
  if (dryRun && report.applied) process.exitCode = 1;
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

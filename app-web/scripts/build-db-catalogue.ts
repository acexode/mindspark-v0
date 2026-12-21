#!/usr/bin/env tsx
/**
 * Writes DB-resident undergraduate course trees (MBBS, Mechanical Engineering)
 * from the declarative specs in scripts/lib/catalogue/ into the local content
 * database. Only subject trees and programmes are written; lessons and
 * questions are generated separately and never touched here.
 *
 *   npx tsx scripts/build-db-catalogue.ts [--dry-run]
 */
import { openContentDb, dbPath } from "../lib/content/db";
import { buildCatalogue, writeCatalogue } from "./lib/catalogue/build";

const dryRun = process.argv.includes("--dry-run");
const build = buildCatalogue();

for (const s of build.subjects) {
  const units = s.topics.reduce((n, t) => n + t.subtopics.length, 0);
  console.log(`ok    ${s.id} ${s.name} — ${s.topics.length} modules, ${units} units`);
}
for (const failure of build.failures) console.error(`FAIL  ${failure}`);

if (build.failures.length) process.exit(1);
if (!dryRun) {
  const db = openContentDb(dbPath(), { create: true })!;
  try {
    writeCatalogue(db, build);
  } finally {
    db.close();
  }
}
console.log(`\n${build.subjects.length} courses ${dryRun ? "validated" : `written to ${dbPath()}`}`);

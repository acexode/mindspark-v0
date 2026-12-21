import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { dbPath, openContentDb } from "../lib/content/db";
import { buildCatalogue, writeCatalogue } from "../scripts/lib/catalogue/build";

/**
 * `data/content.db` is gitignored (it is distributed as a bundle, see SETUP.md), so a fresh clone or worktree has none.
 * The JSON content refers to programmes that live only in that database, so the content guards would fail there.
 * When it is missing, build a catalogue-only database (course trees and programmes, no lessons) in a temporary folder
 * and point every test worker at it with CONTENT_DB_PATH. A checkout that has the real database uses it unchanged.
 */
export default function setup(): (() => void) | undefined {
  if (existsSync(dbPath())) return undefined;
  const dir = mkdtempSync(path.join(tmpdir(), "mindspark-content-db-"));
  const file = path.join(dir, "content.db");
  const build = buildCatalogue();
  if (build.failures.length) throw new Error(`The course catalogue does not validate:\n${build.failures.join("\n")}`);
  const db = openContentDb(file, { create: true });
  if (!db) throw new Error(`Could not create ${file}`);
  try {
    writeCatalogue(db, build);
  } finally {
    db.close();
  }
  process.env.CONTENT_DB_PATH = file;
  return () => rmSync(dir, { recursive: true, force: true });
}

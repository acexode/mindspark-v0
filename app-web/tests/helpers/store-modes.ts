import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";
import type { StoreMode } from "@/lib/server/db/config";

/**
 * Store contract tests run once per storage: the JSON files and PGlite, each in its own temporary folder.
 * Use inside `describe.each(STORE_MODES)`. Test files that use it need `// @vitest-environment node`
 * (PGlite loads its WebAssembly from disk, which it only does outside a browser-like environment).
 */
export const STORE_MODES: StoreMode[] = ["file", "db"];

const KEYS = ["MINDSPARK_STORE", "MINDSPARK_DATA_DIR", "MINDSPARK_DB_DIR", "DATABASE_URL"] as const;

export function useStoreMode(mode: StoreMode): void {
  let dir = "";
  const saved: Partial<Record<(typeof KEYS)[number], string>> = {};

  beforeAll(async () => {
    for (const key of KEYS) saved[key] = process.env[key];
    dir = mkdtempSync(path.join(tmpdir(), `mindspark-${mode}-`));
    process.env.MINDSPARK_STORE = mode;
    process.env.MINDSPARK_DATA_DIR = dir;
    process.env.MINDSPARK_DB_DIR = path.join(dir, "db");
    delete process.env.DATABASE_URL;
    if (mode === "db") {
      // Creating a PGlite folder takes several seconds (it runs initdb); do it here, not inside the first test.
      const { getDb } = await import("@/lib/server/db/client");
      await getDb();
    }
  }, 120_000);

  afterAll(async () => {
    const { closeDb } = await import("@/lib/server/db/client");
    await closeDb();
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(dir, { recursive: true, force: true });
  });
}

/** A fresh profile id per test, so tests in one file never see each other's data. */
export const newProfileId = () => `profile-${Math.random().toString(36).slice(2)}`;

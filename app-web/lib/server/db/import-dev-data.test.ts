// @vitest-environment node
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { importedAccountFor } from "@/lib/server/auth/import-accounts";
import { createDbMockRepo } from "@/lib/server/exams/mock-repo";
import { createDbMaterialRepo } from "@/lib/server/materials/material-repo";
import { createDbProfileRepo } from "@/lib/server/profile/profile-repo";
import { createDbTutorKeyRepo } from "@/lib/server/profile/tutor-key-repo";
import { openPglite, type DbHandle } from "./client";
import { importDevData } from "./import-dev-data";

const FIXTURE = path.join(process.cwd(), "tests", "fixtures", "dev-data");
const PROFILE = "4f1c2a8e-0b7d-4e55-9c3a-1d2e3f405162";
const GUEST = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

let work: string;
let handle: DbHandle;

/** Every file under a folder with its bytes, to prove the import never changes them. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const full = path.join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else out[path.relative(dir, full)] = readFileSync(full, "utf-8");
    }
  };
  walk(dir);
  return out;
}

beforeAll(async () => {
  work = mkdtempSync(path.join(tmpdir(), "mindspark-import-"));
  cpSync(FIXTURE, path.join(work, "source"), { recursive: true });
  handle = await openPglite(path.join(work, "db"));
}, 60_000);

afterAll(async () => {
  await handle?.close();
  rmSync(work, { recursive: true, force: true });
});

describe("importing .dev-data into the database", () => {
  it("counts without writing on a dry run", async () => {
    const report = await importDevData({ sourceDir: path.join(work, "source"), db: handle.db, dryRun: true });
    expect(report).toEqual({
      profiles: { found: 2, imported: 2, skipped: 0 },
      accounts: { found: 2, imported: 2, skipped: 0 },
      tutorKeys: { found: 1, imported: 1, skipped: 0 },
      mockSessions: { found: 3, imported: 3, skipped: 0 },
      materials: { found: 1, imported: 1, skipped: 0 },
    });
    expect(await createDbProfileRepo(async () => handle.db).list()).toEqual([]);
  });

  it("imports everything, keeping ids, hashes, order and content, and leaves the files untouched", async () => {
    const source = path.join(work, "source");
    const before = snapshot(source);
    const report = await importDevData({ sourceDir: source, db: handle.db });
    expect(Object.values(report).every((count) => count.skipped === 0)).toBe(true);
    expect(snapshot(source)).toEqual(before);

    const getDb = async () => handle.db;
    expect((await createDbProfileRepo(getDb).get(PROFILE))?.preferredName).toBe("Amaka");
    expect((await createDbProfileRepo(getDb).get(GUEST))?.preferredName).toBe("Guest");
    const account = await importedAccountFor(handle.db, PROFILE);
    expect(account).toMatchObject({ name: "Amaka", email: "amaka@example.com", username: null });
    expect(account?.createdAt.toISOString()).toBe("2026-11-02T09:15:00.000Z");
    expect(account?.password).toBe(
      "9a87a68603237e57791a7c753d4b697e:b896720173d1dc81f265a244cedb04bca8c6bd3794b9cf9497697f2780d4173bbb65f656b0b4c5dbe119388abf48b923d5bc866e50e38e867eb741e78fc872b5",
    );
    const student = await importedAccountFor(handle.db, "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f");
    expect(student).toMatchObject({ name: "Tunde", username: "tunde.b" });
    expect(student?.email).toMatch(/@no-email\.mindspark\.invalid$/);
    expect(await createDbTutorKeyRepo(getDb).get(PROFILE)).toBe("sk-fixture-not-a-real-key");
    expect((await createDbMockRepo(getDb, "utme-mocks").list(PROFILE)).map((s) => s.id)).toEqual(["mock-new", "mock-old"]);
    expect(await createDbMockRepo(getDb, "ssce-mocks").list(PROFILE)).toHaveLength(1);
    const [material] = await createDbMaterialRepo(getDb).list(PROFILE);
    expect(material).toMatchObject({ id: "m-fixture00001", title: "Photosynthesis notes", attempts: { q1: true } });
  });

  it("is idempotent: a second run imports nothing and changes nothing", async () => {
    const profiles = createDbProfileRepo(async () => handle.db);
    const current = await profiles.get(PROFILE);
    if (!current) throw new Error("expected the imported profile");
    await profiles.put(PROFILE, { ...current, preferredName: "Amaka (changed in the database)" });

    const report = await importDevData({ sourceDir: path.join(work, "source"), db: handle.db });
    expect(Object.values(report).every((count) => count.imported === 0)).toBe(true);
    expect(report.mockSessions).toEqual({ found: 3, imported: 0, skipped: 3 });
    expect((await profiles.get(PROFILE))?.preferredName).toBe("Amaka (changed in the database)");

    const forced = await importDevData({ sourceDir: path.join(work, "source"), db: handle.db, overwrite: true });
    expect(forced.profiles.imported).toBe(2);
    expect((await profiles.get(PROFILE))?.preferredName).toBe("Amaka");
  });
});

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { createFileAccountRepo } from "@/lib/server/accounts/account-repo";
import { importLocalAccount } from "@/lib/server/auth/import-accounts";
import { createDbMockRepo, createFileMockRepo, type StoredMock } from "@/lib/server/exams/mock-repo";
import { createDbMaterialRepo, createFileMaterialRepo } from "@/lib/server/materials/material-repo";
import { createDbProfileRepo, createFileProfileRepo } from "@/lib/server/profile/profile-repo";
import { createDbTutorKeyRepo, createFileTutorKeyRepo } from "@/lib/server/profile/tutor-key-repo";
import type { Db } from "./client";

/**
 * Copies a `.dev-data` folder into the database. Idempotent: anything already in the database is left alone
 * (so running it twice, or after students have used the database, changes nothing), unless `overwrite` is set,
 * which replaces profiles and tutor keys with the files' versions. It only reads the JSON files, never deletes them.
 */
export const MOCK_FOLDERS = ["utme-mocks", "ssce-mocks", "homework"] as const;

export interface ImportCount {
  found: number;
  imported: number;
  skipped: number;
}
export type ImportReport = Record<"profiles" | "accounts" | "tutorKeys" | "mockSessions" | "materials", ImportCount>;

export interface ImportOptions {
  sourceDir: string;
  db: Db;
  dryRun?: boolean;
  overwrite?: boolean;
}

const empty = (): ImportCount => ({ found: 0, imported: 0, skipped: 0 });

/** Profile ids that have a file in a per-profile folder (materials, mocks). */
function profileFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length))
    .filter((id) => /^[A-Za-z0-9_-]+$/.test(id));
}

export async function importDevData({ sourceDir, db, dryRun = false, overwrite = false }: ImportOptions): Promise<ImportReport> {
  const source = () => sourceDir;
  const getDb = async () => db;
  const report: ImportReport = { profiles: empty(), accounts: empty(), tutorKeys: empty(), mockSessions: empty(), materials: empty() };
  const tally = (count: ImportCount, write: boolean) => {
    count.found += 1;
    if (write) count.imported += 1;
    else count.skipped += 1;
    return write && !dryRun;
  };

  const profilesTo = createDbProfileRepo(getDb);
  for (const { id, profile } of await createFileProfileRepo(source).list()) {
    const write = overwrite || !(await profilesTo.get(id));
    if (tally(report.profiles, write)) await profilesTo.put(id, profile);
  }

  // Accounts become Better Auth users with their scrypt hashes unchanged, so passwords keep working.
  for (const account of await createFileAccountRepo(source).list()) {
    const write = await importLocalAccount(db, account, { dryRun: true });
    if (tally(report.accounts, write)) await importLocalAccount(db, account);
  }

  const keysTo = createDbTutorKeyRepo(getDb);
  for (const { profileId, key } of await createFileTutorKeyRepo(source).list()) {
    const write = overwrite || !(await keysTo.get(profileId));
    if (tally(report.tutorKeys, write)) await keysTo.set(profileId, key);
  }

  for (const folder of MOCK_FOLDERS) {
    const from = createFileMockRepo<StoredMock>(source, folder);
    const to = createDbMockRepo<StoredMock>(getDb, folder);
    for (const profileId of profileFiles(path.join(sourceDir, folder))) {
      const existing = new Set((await to.list(profileId)).map((s) => s.id));
      // The file lists newest first; saving oldest first keeps that order in the database.
      for (const session of [...(await from.list(profileId))].reverse()) {
        if (tally(report.mockSessions, !existing.has(session.id))) await to.save(profileId, session);
      }
    }
  }

  const materialsFrom = createFileMaterialRepo(source);
  const materialsTo = createDbMaterialRepo(getDb);
  for (const profileId of profileFiles(path.join(sourceDir, "materials"))) {
    const existing = new Set((await materialsTo.list(profileId)).map((m) => m.id));
    for (const material of await materialsFrom.list(profileId)) {
      if (tally(report.materials, !existing.has(material.id))) await materialsTo.insert(profileId, material);
    }
  }

  return report;
}

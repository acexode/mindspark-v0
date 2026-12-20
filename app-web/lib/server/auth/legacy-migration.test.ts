// @vitest-environment node
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { migrationsDir } from "@/lib/server/db/config";
import { hashPassword, verifyPassword } from "./password";

/**
 * A database made before Better Auth has accounts in the old `accounts` table. Migration 0001 must carry them into
 * Better Auth's tables with their hashes, so those students still log in.
 */
const work = mkdtempSync(path.join(tmpdir(), "mindspark-legacy-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("migrating accounts made before Better Auth", () => {
  it("moves them into auth_users and auth_accounts, keeping ids and password hashes", async () => {
    // A copy of the migrations folder that stops after 0000, to build an old database.
    const oldMigrations = path.join(work, "migrations-0000");
    cpSync(migrationsDir(), oldMigrations, { recursive: true });
    const journalFile = path.join(oldMigrations, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalFile, "utf-8")) as { entries: { tag: string }[] };
    writeFileSync(journalFile, JSON.stringify({ ...journal, entries: journal.entries.filter((e) => e.tag === "0000_init") }));

    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = await PGlite.create(path.join(work, "db"));
    try {
      const db = drizzle(client);
      await migrate(db, { migrationsFolder: oldMigrations });
      const hash = await hashPassword("old but good");
      await client.query(
        `insert into accounts (id, profile_id, name, email, password_hash, created_at) values ($1, $2, $3, $4, $5, $6)`,
        ["acc-1", "profile-old", "Ngozi", "ngozi@example.com", hash, "2026-10-01T10:00:00.000Z"],
      );

      await migrate(db, { migrationsFolder: migrationsDir() });
      const users = await client.query<{ id: string; email: string; profile_id: string; name: string }>(`select id, email, profile_id, name from auth_users`);
      expect(users.rows).toEqual([{ id: "acc-1", email: "ngozi@example.com", profile_id: "profile-old", name: "Ngozi" }]);
      const creds = await client.query<{ user_id: string; provider_id: string; account_id: string; password: string }>(
        `select user_id, provider_id, account_id, password from auth_accounts`,
      );
      expect(creds.rows).toEqual([{ user_id: "acc-1", provider_id: "credential", account_id: "acc-1", password: hash }]);
      expect(await verifyPassword("old but good", creds.rows[0]?.password ?? "")).toBe(true);
      const old = await client.query<{ name: string | null }>(`select to_regclass('public.accounts') as name`);
      expect(old.rows[0]?.name).toBeNull();
    } finally {
      await client.close();
    }
  }, 120_000);
});

import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getTableName } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { schema } from "@/lib/server/db/schema";

vi.mock("server-only", () => ({}));

const { ERASERS } = await import("@/lib/server/erasure");
const { SESSION_STORES } = await import("@/lib/server/exams/session-erasure");

/**
 * Deleting a student must reach every store (lib/server/erasure). These checks fail when a new store appears that
 * nobody has taught deletion about. The fix is to give the store an eraser and list it in lib/server/erasure/index.ts,
 * or, if it truly holds nothing about a student, to say why below. Never to relax the test.
 */
const ROOT = process.cwd();

/** Modules that persist something (a byMode store, a session store, a file or a row written). */
const PERSISTS = /byMode\(|createMockStore(<[^>]*>)?\(|writeFileSync\(|appendFileSync\(|renameSync\(|\.insert\(/;

/** Tables that hold nothing about any one student, and why. */
const NO_STUDENT_TABLES: Record<string, string> = {
  schools: "the school itself: its name, place, phone number and subjects",
  school_classes: "a school's classes; who is in one is in school_students",
  school_teaching: "which member of staff teaches what; the person is in school_staff",
  school_result_sheets: "a class's results for a term: dates, who handed in, how it is marked",
  school_scores: "the school's own marks, kept as its record; they point at the name on its class list, never at an account, and that link goes with the account",
  school_report_cards: "the school's own report cards, kept as its record in the same way",
  school_registers: "the school's own registers, kept as its record in the same way",
  school_notices: "what the school wrote to everyone; who opened one is in school_notice_reads",
  ai_reply_cache: "replies the same for everyone; no profile id, and the prompt holds no student's words, memory or history",
};

/** Each persisting module, and the eraser that deletes what it keeps for a profile, or why it keeps nothing. */
const COVERED: Record<string, string> = {
  "lib/server/accounts/account-repo.ts": "account",
  "lib/server/ai/usage/store.ts": "ai-usage",
  "lib/server/ai/usage/usage-repo.ts": "ai-usage",
  "lib/server/accounts/store.ts": "account",
  "lib/server/auth/attempt-store.ts": "account",
  "lib/server/auth/index.ts": "account",
  "lib/server/auth/db-backend.ts": "account",
  "lib/server/auth/lockout-store.ts": "account",
  "lib/server/evidence/db-store.ts": "evidence",
  "lib/server/evidence/store.ts": "evidence",
  "lib/server/exams/mock-repo.ts": "sessions",
  "lib/server/exams/mock-store.ts": "sessions",
  "lib/server/exams/session-erasure.ts": "sessions",
  "lib/server/maths-workspace/drafts.ts": "sessions",
  "lib/server/homework/store.ts": "sessions",
  "lib/server/materials/material-repo.ts": "materials",
  "lib/server/materials/store.ts": "materials",
  "lib/server/profile/profile-repo.ts": "profile",
  "lib/server/profile/store.ts": "profile",
  "lib/server/profile/tutor-key-repo.ts": "tutor-key",
  "lib/server/profile/tutor-key-store.ts": "tutor-key",
  "lib/server/ssce/mock-store.ts": "sessions",
  "lib/server/igcse/paper-store.ts": "sessions",
  "lib/server/teach-back/attempts.ts": "sessions",
  "lib/server/utme/mock-store.ts": "sessions",
  "lib/server/arena/store.ts": "sessions",
  "lib/server/arena-live/room-repo.ts": "arena-rooms",
  "lib/server/arena-live/store.ts": "arena-rooms",
  "lib/server/board/store.ts": "boards",
  "lib/server/board/board-repo.ts": "boards",
  "lib/server/classes/store.ts": "class-member",
  "lib/server/classes/file-repo.ts": "class-member",
  "lib/server/classes/db-repo.ts": "class-member",
  "lib/server/schools/repo.ts": "school-links",
  "lib/server/schools/repo-records.ts": "school-links",
  "lib/server/schools/log.ts": "school-links",
  "lib/server/schools/invites.ts": "school-links",
  "lib/server/adults/guardians.ts": "school-links",
  "lib/server/viva/store.ts": "viva",
  "lib/server/viva/viva-repo.ts": "viva",
};
const NO_STUDENT_DATA: Record<string, string> = {
  "lib/server/ai/usage/reply-cache-repo.ts": "model replies shared by every student, keyed by a prompt that holds nothing of a student's",
  "lib/server/auth/import-accounts.ts": "copies local accounts into the auth tables, which the account eraser covers",
  "lib/server/auth/instance.ts": "writes the server's own auth secret, not a student's",
  "lib/server/db/import-classes.ts": "copies classes into the database tables, which the class erasers cover",
  "lib/server/db/import-dev-data.ts": "copies .dev-data into the database tables, each covered by its own eraser",
  "lib/server/hub/settings.ts": "a school server's own choices (address, drive, a key made from the password for copies). Safety copies themselves keep a deleted student until they expire, as the privacy notice says of backups",
  "lib/server/secrets/secret-key.ts": "writes the server's own encryption key, not a student's",
};

function sourceFiles(): string[] {
  const output = execSync(`find lib/server features app -type f \\( -name "*.ts" -o -name "*.tsx" \\)`, { cwd: ROOT, encoding: "utf-8" });
  return output
    .split("\n")
    .filter(Boolean)
    .filter((file) => !file.includes(".test."));
}

describe("deleting a student reaches every store", () => {
  const names = new Set(ERASERS.map((eraser) => eraser.name));
  const files = sourceFiles();

  it("has one eraser per store, each with a unique name", () => {
    expect(names.size).toBe(ERASERS.length);
    expect(ERASERS.at(-1)?.name).toBe("account"); // the account goes last, so a failure leaves a way back in
  });

  it("claims every database table", () => {
    const claimed = new Set(ERASERS.flatMap((eraser) => eraser.tables));
    const unclaimed = Object.values(schema)
      .map((table) => getTableName(table))
      .filter((name) => !claimed.has(name) && !(name in NO_STUDENT_TABLES));
    expect(unclaimed).toEqual([]);
  });

  it("knows every session store made with createMockStore", () => {
    const used = new Set<string>();
    for (const file of files) {
      for (const match of readFileSync(path.join(ROOT, file), "utf-8").matchAll(/createMockStore(?:<[^>]*>)?\(\s*["'`]([^"'`]+)["'`]/g)) {
        if (match[1]) used.add(match[1]);
      }
    }
    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((name) => !(SESSION_STORES as readonly string[]).includes(name))).toEqual([]);
  });

  it("accounts for every module that persists data", () => {
    const persisting = files.filter((file) => PERSISTS.test(readFileSync(path.join(ROOT, file), "utf-8")));
    expect(persisting.length).toBeGreaterThan(5);
    const unknown = persisting.filter((file) => !(file in COVERED) && !(file in NO_STUDENT_DATA));
    expect(unknown).toEqual([]);
    for (const [file, eraser] of Object.entries(COVERED)) expect(names.has(eraser), `${file} -> ${eraser}`).toBe(true);
  });
});

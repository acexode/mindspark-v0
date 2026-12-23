// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openContentDb, upsertDoc } from "../../lib/content/db";
import { applyFixes, readFixFiles, type DbFix } from "./db-fixes";

const FILE = path.join(process.cwd(), "content/subjects/mathematics/topics/algebra/linear-equations.questions.json");
const DOC = "a-question-file";

interface Doc {
  questions: { id: string; stem: string; type: string; correctOptionId?: string; options?: { id: string; text: string }[] }[];
}
const source = JSON.parse(readFileSync(FILE, "utf8")) as Doc;
const mcq = source.questions.find((q) => q.type === "mcq")!;
const option = mcq.options!.find((o) => o.id !== mcq.correctOptionId)!;
const at = ["questions", mcq.id, "options", option.id, "text"];
const fix = (from: unknown, to: unknown, where: DbFix["at"] = at): DbFix => ({ kind: "questions", doc: DOC, at: where, from, to });

let dir: string;
let db: DatabaseSync;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "fixes-"));
  db = openContentDb(path.join(dir, "content.db"), { create: true })!;
  upsertDoc(db, { kind: "questions", id: DOC, subjectId: "ug.x", data: source, reviewStatus: "human_verified" });
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const row = () => db.prepare("SELECT json, review_status s FROM documents WHERE id = ?").get(DOC) as { json: string; s: string };
const text = () => (JSON.parse(row().json) as Doc).questions.find((q) => q.id === mcq.id)!.options!.find((o) => o.id === option.id)!.text;

describe("course database corrections", () => {
  it("changes the old words to the new, once, and no longer calls the unit checked by a person", () => {
    const fixes = [fix(option.text, "A new wrong answer")];
    expect(applyFixes(db, fixes)).toMatchObject({ applied: 1, already: 0, conflicts: [] });
    expect(text()).toBe("A new wrong answer");
    expect(row().s).toBe("ai_reviewed");
    expect(applyFixes(db, fixes)).toMatchObject({ applied: 0, already: 1, conflicts: [] });
  });

  it("leaves words alone that someone has changed since, and says where", () => {
    const report = applyFixes(db, [fix("Not what is there", "A new wrong answer")]);
    expect(report).toMatchObject({ applied: 0, conflicts: [expect.stringContaining(mcq.id)] });
    expect(text()).toBe(option.text);
  });

  it("brings a copy at any stage to the latest wording when a place was corrected twice", () => {
    const first = fix(option.text, "Second wording");
    const both = [first, fix("Second wording", "Third wording")];
    applyFixes(db, [first]);
    expect(applyFixes(db, both).applied).toBe(1);
    expect(text()).toBe("Third wording");
    expect(applyFixes(db, both)).toMatchObject({ applied: 0, already: 1, conflicts: [] });
  });

  it("writes nothing at all if a unit would stop being valid", () => {
    expect(() => applyFixes(db, [fix(option.text, "Fine"), fix(mcq.stem, 7, ["questions", mcq.id, "stem"])])).toThrow(/no longer be valid/);
    expect(text()).toBe(option.text);
  });

  it("only counts when asked to check, and counts units this copy lacks", () => {
    const report = applyFixes(db, [fix(option.text, "Fine"), { ...fix("a", "b"), doc: "another" }], { dryRun: true });
    expect(report).toMatchObject({ applied: 1, absent: 1 });
    expect(text()).toBe(option.text);
  });

  it("reads every correction file in the repository", () => {
    const folder = path.join(process.cwd(), "content/db-fixes");
    if (existsSync(folder)) expect(readFixFiles(folder).length).toBeGreaterThan(0);
  });
});

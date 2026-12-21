import { describe, expect, it } from "vitest";
import { getContentIndex, getMisconception } from "./loader";
import { misconceptionNote } from "./misconception-note";
import { toPublicQuestion, type Question } from "./schema";

/** A real bank question whose wrong option maps to a catalogued misconception. */
function mappedQuestion(): { question: Question; optionId: string; misconceptionId: string } {
  for (const question of getContentIndex().questionById.values()) {
    const entry = Object.entries(question.optionMisconceptions ?? {})[0];
    if (entry && getMisconception(entry[1])) return { question, optionId: entry[0], misconceptionId: entry[1] };
  }
  throw new Error("No question maps an option to a misconception");
}

describe("misconceptionNote", () => {
  const { question, optionId, misconceptionId } = mappedQuestion();

  it("names the mistake behind a wrong option, in the student's wording, with lessons to revisit", () => {
    const note = misconceptionNote(question, optionId, false);
    const misconception = getMisconception(misconceptionId)!;
    expect(note).toMatchObject({ id: misconceptionId, name: misconception.name, explanation: misconception.studentWording });
    expect(note!.remedies.length).toBeGreaterThan(0);
    expect(note!.remedies.length).toBeLessThanOrEqual(2);
    for (const remedy of note!.remedies) expect(remedy.href).toMatch(/^\/learn\/[^/]+\/[^/]+\/[^/]+$/);
  });

  it("offers the question's own lesson first when the remedy includes it", () => {
    const own = getMisconception(misconceptionId)!.remedy.lessonIds.includes(`${question.subtopicId}.lesson`);
    if (!own) return;
    const slug = question.subtopicId.split(".").at(-1)!;
    expect(misconceptionNote(question, optionId, false)!.remedies[0].href.endsWith(`/${slug}`)).toBe(true);
  });

  it("keeps teacher-only fields on the server", () => {
    const note = misconceptionNote(question, optionId, false)!;
    expect(note).not.toHaveProperty("description");
    expect(note).not.toHaveProperty("remedy");
    expect(JSON.stringify(note)).not.toContain("probe");
  });

  it("says nothing for a right answer, a blank, or an option with no mapping", () => {
    expect(misconceptionNote(question, optionId, true)).toBeNull();
    expect(misconceptionNote(question, undefined, false)).toBeNull();
    expect(misconceptionNote(question, question.correctOptionId, false)).toBeNull();
    expect(misconceptionNote({ ...question, optionMisconceptions: { [optionId]: "sec.mathematics.mc.not-in-catalogue" } }, optionId, false)).toBeNull();
  });

  it("is never derivable from the public question", () => {
    expect(toPublicQuestion(question)).not.toHaveProperty("optionMisconceptions");
  });
});

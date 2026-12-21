import { describe, expect, it } from "vitest";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { applyCourseEvidence } from "./record";

// Only the fields applyCourseEvidence reads; the rest of a Question is irrelevant here.
const question = { id: "sec.mathematics.algebra.linear-equations.q1", subtopicId: "sec.mathematics.algebra.linear-equations", difficulty: 2 } as Question;

describe("applyCourseEvidence", () => {
  it("puts a wrong exam answer in the mistakes notebook", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, false, "2026-12-14", { src: "utme", into: [] });
    expect(next.mistakes?.items.map((i) => i.questionId)).toEqual([question.id]);
  });

  it("leaves the notebook alone for a right answer to a question never missed", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14", { src: "utme", into: [] });
    expect(next.mistakes?.items ?? []).toEqual([]);
  });

  it("does not record a question left blank", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, false, "2026-12-14", { src: "utme", into: [] }, false);
    expect(next.mistakes).toBeUndefined();
  });

  it("still counts the answer toward course mastery", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14", { src: "utme", into: [] });
    expect(next.mastery[question.subtopicId]).toBeDefined();
    expect(next.answeredQuestionIds).toBeDefined();
  });

  it("leaves exactly one evidence event for the caller to log, with the chosen option", () => {
    const into: EvidenceEvent[] = [];
    applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, false, "2026-12-14", { src: "ssce", opt: "c", into });
    expect(into).toEqual([expect.objectContaining({ k: "answer", q: question.id, sub: question.subtopicId, ok: false, opt: "c", src: "ssce" })]);
  });

  it("weighs a rated answer the way course practice does: a right guess counts for half", () => {
    const sure = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14", { src: "utme", conf: 3, into: [] });
    const guess = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14", { src: "utme", conf: 1, into: [] });
    expect(guess.xp).toBe(Math.round(sure.xp / 2));
    expect(guess.mastery[question.subtopicId].score).toBeLessThan(sure.mastery[question.subtopicId].score);
    expect(guess.mastery[question.subtopicId].returnBy).toBeDefined();
  });

  it("brings the subtopic back soon after a confident miss, and logs the rating", () => {
    const into: EvidenceEvent[] = [];
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, false, "2026-12-14", { src: "ssce", opt: "b", conf: 3, into });
    expect(next.mastery[question.subtopicId].returnBy).toBeDefined();
    expect(into).toEqual([expect.objectContaining({ conf: 3, src: "ssce" })]);
  });

  it("changes nothing when no rating was asked", () => {
    const into: EvidenceEvent[] = [];
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14", { src: "utme", into });
    expect(next.mastery[question.subtopicId].returnBy).toBeUndefined();
    expect(into[0]).not.toHaveProperty("conf");
  });
});

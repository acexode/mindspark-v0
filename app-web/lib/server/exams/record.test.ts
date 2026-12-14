import { describe, expect, it } from "vitest";
import type { Question } from "@/lib/content/schema";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { applyCourseEvidence } from "./record";

// Only the fields applyCourseEvidence reads; the rest of a Question is irrelevant here.
const question = { id: "sec.mathematics.algebra.linear-equations.q1", subtopicId: "sec.mathematics.algebra.linear-equations", difficulty: 2 } as Question;

describe("applyCourseEvidence", () => {
  it("puts a wrong exam answer in the mistakes notebook", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, false, "2026-12-14");
    expect(next.mistakes?.items.map((i) => i.questionId)).toEqual([question.id]);
  });

  it("leaves the notebook alone for a right answer to a question never missed", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14");
    expect(next.mistakes?.items ?? []).toEqual([]);
  });

  it("does not record a question left blank", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, false, "2026-12-14", false);
    expect(next.mistakes).toBeUndefined();
  });

  it("still counts the answer toward course mastery", () => {
    const next = applyCourseEvidence(DEFAULT_STUDENT_PROFILE, question, true, "2026-12-14");
    expect(next.mastery[question.subtopicId]).toBeDefined();
    expect(next.answeredQuestionIds).toBeDefined();
  });
});

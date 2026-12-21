import { describe, expect, it, vi } from "vitest";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/utme/bank", () => ({ lineForQuestion: () => null }));
vi.mock("@/lib/server/ssce/bank", () => ({ lineForQuestion: () => null }));

const { applyGradedAnswer } = await import("@/lib/server/utme/record");
const { applySsceAnswer } = await import("@/lib/server/ssce/record");

const question = { id: "sec.mathematics.algebra.linear-equations.q1", subtopicId: "sec.mathematics.algebra.linear-equations", difficulty: 2 } as Question;
const withUtme: StudentProfile = {
  ...DEFAULT_STUDENT_PROFILE,
  utme: { lineStats: {}, reviewQueue: [], planDays: {} } as unknown as NonNullable<StudentProfile["utme"]>,
};

describe("confidence in exam-prep practice", () => {
  it("UTME practice passes the rating through to course mastery", () => {
    const into: EvidenceEvent[] = [];
    const guess = applyGradedAnswer(withUtme, question, true, "p", "2026-12-14", { opt: "a", conf: 1, into });
    const sure = applyGradedAnswer(withUtme, question, true, "p", "2026-12-14", { opt: "a", conf: 3, into: [] });
    expect(guess.xp).toBeLessThan(sure.xp);
    expect(guess.mastery[question.subtopicId].returnBy).toBeDefined();
    expect(into).toEqual([expect.objectContaining({ src: "utme", conf: 1 })]);
  });

  it("WAEC/NECO practice passes the rating through to course mastery", () => {
    const into: EvidenceEvent[] = [];
    const guess = applySsceAnswer(DEFAULT_STUDENT_PROFILE, question, true, "p", "2026-12-14", { opt: "a", conf: 1, into });
    const plain = applySsceAnswer(DEFAULT_STUDENT_PROFILE, question, true, "p", "2026-12-14", { opt: "a", into: [] });
    expect(guess.xp).toBeLessThan(plain.xp);
    expect(into).toEqual([expect.objectContaining({ src: "ssce", conf: 1 })]);
  });
});

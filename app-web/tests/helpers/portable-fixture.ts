import type { ExportPayload } from "@/lib/domain/portable/payload";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";

export const SUB = "sec.mathematics.algebra.linear-equations";

/** A version 1 file's payload, as written by the first release of export. Keep it passing when version 2 arrives. */
export function v1Payload(overrides: Partial<ExportPayload> = {}): ExportPayload {
  return {
    profile: {
      ...DEFAULT_STUDENT_PROFILE,
      preferredName: "Amina",
      classLevel: "SS3",
      onboarded: true,
      selectedSubjectIds: ["sec.mathematics", "sec.physics"],
      xp: 120,
      mastery: { [SUB]: { subtopicId: SUB, score: 64, state: "proficient", evidenceCount: 9, lastPractisedAt: "2026-12-10T09:00:00.000Z" } },
      activity: { "2026-12-01": { answered: 5, correct: 4, lessons: 1 }, "2026-12-10": { answered: 4, correct: 2, lessons: 0 } },
      visitedSubtopicIds: { [SUB]: "2026-12-01T09:00:00.000Z" },
    } as ExportPayload["profile"],
    evidence: [
      { k: "lesson", at: "2026-12-01T09:00:00.000Z", sub: SUB },
      { k: "answer", at: "2026-12-01T09:05:00.000Z", q: `${SUB}.q001`, sub: SUB, ok: true, src: "practice" },
      { k: "answer", at: "2026-12-10T09:05:00.000Z", q: `${SUB}.q002`, sub: SUB, ok: false, src: "practice", opt: "b" },
    ],
    materials: [],
    sessions: {
      "utme-mocks": [
        { id: "mock-new", deadline: "2026-12-12T11:00:00.000Z" },
        { id: "mock-done", deadline: "2026-12-11T11:00:00.000Z", submittedAt: "2026-12-11T10:50:00.000Z" },
      ],
      "ssce-mocks": [],
      "teach-back": [{ id: SUB, deadline: "2999-12-31T00:00:00.000Z", answer: "You move terms across", coverage: 70 }],
      // Version 4. A real version 1 file has no homework list; the migration adds an empty one (portable.test.ts).
      homework: [],
      "igcse-papers": [],
    },
    account: null,
    ...overrides,
  };
}


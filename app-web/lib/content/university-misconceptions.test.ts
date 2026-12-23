import { describe, expect, it } from "vitest";
import { getContentIndex } from "./loader";
import { PROBE_COUNT } from "@/lib/domain/misconceptions/check";
import { SUSPECT_MIN_QUESTIONS } from "@/lib/domain/misconceptions/detect";

/** Two different questions raise a pattern and three more check it, so each mistake needs at least five. */
const NEEDED = SUSPECT_MIN_QUESTIONS + PROBE_COUNT;
const COURSES = [
  "ug.cs-programming-fundamentals",
  "ug.cs-data-structures-algorithms",
  "ug.cs-discrete-mathematics",
  "ug.cve-engineering-mechanics",
  "ug.cve-engineering-mathematics-1",
  "ug.cve-structural-mechanics-1",
];
const index = getContentIndex();

describe.each(COURSES)("mistake patterns of %s", (courseId) => {
  const catalogue = index.misconceptionsBySubjectId.get(courseId) ?? [];
  const questions = [...index.questionById.values()].filter((q) => q.subtopicId.startsWith(`${courseId}.`));

  it("has 12 to 20 mistakes, each with enough questions to find and check it", () => {
    expect(catalogue.length).toBeGreaterThanOrEqual(12);
    expect(catalogue.length).toBeLessThanOrEqual(20);
    for (const { id, remedy } of catalogue) {
      const mapped = questions.filter((q) => q.optionMisconceptions && Object.values(q.optionMisconceptions).includes(id));
      expect(mapped.length, id).toBeGreaterThanOrEqual(NEEDED);
      expect(remedy.probeQuestionIds.length, id).toBe(PROBE_COUNT);
      expect(remedy.lessonIds.length, id).toBeGreaterThan(0);
    }
  });

  it("speaks to an undergraduate", () => {
    for (const { id, studentWording } of catalogue) expect(studentWording, id).not.toMatch(/\b(teacher|SS[123]|JSS)\b/);
  });
});

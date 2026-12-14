import { describe, expect, it } from "vitest";
import { getContentIndex } from "./loader";
import { buildSsceContent, readySsceSubjects, validateSsce } from "./ssce";

describe("SSCE exam content", () => {
  const content = buildSsceContent();

  it("loads exam.json and a syllabus for every subject it lists", () => {
    expect(content.errors).toEqual([]);
    expect(readySsceSubjects(content).map((s) => s.subjectId)).toEqual(content.exam?.subjects.map((s) => s.subjectId));
  });

  /** Builds the whole content index, which is I/O bound and slow when the full suite runs in parallel. */
  it("maps every line to real subtopics with WAEC/NECO objective and theory questions behind them", () => {
    const index = getContentIndex();
    expect(validateSsce(index)).toEqual([]);
    for (const [subjectId, syllabus] of content.syllabi) {
      const questions = syllabus.sections.flatMap((s) => s.lines.flatMap((l) => l.subtopicIds.flatMap((id) => index.questionsBySubtopicId.get(id) ?? [])));
      const ssce = questions.filter((q) => q.examMeta.board === "WAEC" || q.examMeta.board === "NECO");
      expect(ssce.filter((q) => q.type === "mcq").length, subjectId).toBeGreaterThan(200);
      expect(ssce.filter((q) => q.type === "theory" && (q.markingGuide?.length ?? 0) >= 3).length, subjectId).toBeGreaterThanOrEqual(20);
      // Generated theory questions never pose as a real paper.
      for (const q of ssce.filter((x) => x.type === "theory" && x.examMeta.style === "exam-pattern")) expect(q.examMeta.year, q.id).toBeUndefined();
    }
  }, 30_000);
});

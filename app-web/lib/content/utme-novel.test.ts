import { describe, expect, it } from "vitest";
import { getContentIndex } from "./loader";
import { buildUtmeContent, validateUtme } from "./utme";

describe("UTME set novel", () => {
  const content = buildUtmeContent();
  const novel = content.novel;

  it("loads the pack exam.json names", () => {
    expect(content.errors).toEqual([]);
    expect(novel?.id).toBe(content.exam?.setNovel);
  });

  /** Builds the whole content index, which is I/O bound and slow when the full suite runs in parallel. */
  it("gives every chapter questions from the novel's own subtopic", () => {
    const index = getContentIndex();
    for (const chapter of novel!.chapters) {
      expect(chapter.questionIds.length).toBeGreaterThan(0);
      for (const id of chapter.questionIds) expect(index.questionById.get(id)?.subtopicId).toBe(novel!.questionSubtopicId);
    }
    expect(validateUtme(index)).toEqual([]);
  }, 30_000);

  it("reports the novel's questions against the reading-text line", () => {
    expect(content.lineBySubtopicId.get(novel!.questionSubtopicId)).toBe(novel!.lineId);
  });
});

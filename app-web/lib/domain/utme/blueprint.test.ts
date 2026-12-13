import { describe, expect, it } from "vitest";
import type { UtmeExamSubject, UtmeSyllabus } from "@/lib/content/utme-schema";
import { buildPaper, lineWeights, scaleParts } from "./blueprint";
import { seededRng } from "./random";
import type { QuestionRef } from "./types";

const syllabus: UtmeSyllabus = {
  subjectId: "sec.physics",
  name: "Physics",
  source: { title: "s", url: "https://example.org" },
  sections: [
    {
      id: "mech",
      name: "Mechanics",
      lines: [
        { id: "utme.physics.motion", title: "Motion", objectives: [], subtopicIds: ["sec.physics.a.b"], pastPaperCount: 29 },
        { id: "utme.physics.heat", title: "Heat", objectives: [], subtopicIds: ["sec.physics.a.c"], pastPaperCount: 9 },
      ],
    },
  ],
};
const physics: UtmeExamSubject = { subjectId: "sec.physics", displayName: "Physics", syllabus: "physics", questionCount: 40 };

function bank(lineId: string, n: number, extra: Partial<QuestionRef> = {}): QuestionRef[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${lineId}.q${i}`, subtopicId: "sec.physics.a.b", lineId, difficulty: 2, optionCount: 4, ...extra }));
}

describe("buildPaper", () => {
  it("weights lines by past-paper frequency", () => {
    const w = lineWeights(physics, syllabus);
    expect(w["utme.physics.motion"]).toBe(30);
    const paper = buildPaper({ subject: physics, syllabus, pool: [...bank("utme.physics.motion", 60), ...bank("utme.physics.heat", 60)], answered: new Set(), rng: seededRng("t") });
    expect(paper.questionIds).toHaveLength(40);
    expect(paper.questionIds.filter((id) => id.startsWith("utme.physics.motion"))).toHaveLength(30);
    expect(paper.shortfall).toEqual([]);
  });

  it("never uses five-option questions and fills a thin line from the rest of the subject", () => {
    const pool = [...bank("utme.physics.motion", 5), ...bank("utme.physics.motion", 20, { optionCount: 5 }).map((q) => ({ ...q, id: `${q.id}x` })), ...bank("utme.physics.heat", 60)];
    const paper = buildPaper({ subject: physics, syllabus, pool, answered: new Set(), rng: seededRng("t") });
    expect(paper.questionIds).toHaveLength(40);
    expect(paper.questionIds.some((id) => id.endsWith("x"))).toBe(false);
    expect(paper.shortfall).toEqual([{ label: "Motion", missing: 25 }]);
  });

  it("prefers questions the student has not answered", () => {
    const pool = bank("utme.physics.heat", 50);
    const answered = new Set(pool.slice(0, 40).map((q) => q.id));
    const paper = buildPaper({ subject: physics, syllabus, pool, count: 10, answered, rng: seededRng("t") });
    expect(paper.questionIds.every((id) => !answered.has(id))).toBe(true);
  });

  it("keeps questions that share a passage together", () => {
    const passage = bank("utme.physics.heat", 4, { passageId: "sec.physics.a.c.p01" }).map((q, i) => ({ ...q, id: `p${i}` }));
    const paper = buildPaper({ subject: physics, syllabus, pool: [...passage, ...bank("utme.physics.heat", 30)], count: 40, answered: new Set(), rng: seededRng("seed-2") });
    const positions = passage.map((q) => paper.questionIds.indexOf(q.id)).sort((a, b) => a - b);
    expect(positions[3] - positions[0]).toBe(3);
  });

  it("keeps a passage's questions in reading order, whatever their difficulty", () => {
    const passage = bank("utme.physics.heat", 12, { passageId: "sec.physics.a.c.p01" }).map((q, i) => ({
      ...q,
      id: `sec.physics.a.c.q${String(i + 1).padStart(3, "0")}`,
      difficulty: (i % 3 === 0 ? 3 : 1) as 1 | 3,
    }));
    const paper = buildPaper({ subject: physics, syllabus, pool: [...passage].reverse(), count: 12, answered: new Set(), gentle: true, rng: seededRng("order") });
    expect(paper.questionIds).toEqual(passage.map((q) => q.id));
  });
});

describe("scaleParts", () => {
  it("shrinks fixed parts to a shorter paper while keeping the total", () => {
    const parts = [{ count: 10 }, { count: 10 }, { count: 5 }, { count: 5 }];
    const scaled = scaleParts(parts, 15);
    expect(scaled.reduce((n, p) => n + p.count, 0)).toBe(15);
  });
});

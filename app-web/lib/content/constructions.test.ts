import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkConstruction } from "@/lib/domain/board/geometry/check";
import type { GeoObject } from "@/lib/domain/board/geometry/types";
import { evaluate } from "@/lib/domain/board/geometry/evaluate";
import { toPublicConstruction } from "./construction-schema";
import { constructionIssues } from "./construction-validate";
import { constructionFor, constructionMatchesQuestion } from "./constructions";
import { getContentIndex } from "./loader";
import { loadConstructions } from "./constructions-load";

const { constructions, errors } = loadConstructions(path.join(process.cwd(), "content"));
const subjectOf = (id: string) => id.split(".").slice(0, 2).join(".");

describe("construction tasks", () => {
  it("load, and there are enough of them", () => {
    expect(errors).toEqual([]);
    expect(constructions.length).toBeGreaterThanOrEqual(10);
  });

  it.each(constructions.map((c) => [c.id, c] as const))("%s: the solution passes and the rest is sound", (_id, task) => {
    expect(constructionIssues(task, subjectOf)).toEqual([]);
  });

  it.each(constructions.map((c) => [c.id, c] as const))("%s: the same picture drawn with loose points does not pass", (_id, task) => {
    // Every point the student built becomes a free dot in exactly the right place: perfect to the eye, but nothing holds it.
    const at = evaluate(task.solution);
    const dotted = task.solution.map((o): GeoObject => {
      const shape = at.get(o.id);
      return !o.given && o.k === "meet" && shape?.k === "point" ? { id: o.id, k: "point", x: shape.x, y: shape.y } : o;
    });
    expect(checkConstruction(dotted, task.goal).status).toBe("by-eye");
  });

  it.each(constructions.map((c) => [c.id, c] as const))("%s: half the work does not pass", (_id, task) => {
    const added = task.solution.length - task.start.length;
    const half = task.solution.slice(0, task.start.length + Math.ceil(added / 2));
    expect(["not-yet", "by-eye"]).toContain(checkConstruction(half, task.goal).status);
  });

  it("send no solution, step or answer to the browser", () => {
    for (const task of constructions) {
      const text = JSON.stringify(toPublicConstruction(task));
      expect(text).not.toContain(task.steps[0]!.text);
      expect(text).not.toContain(task.why);
      expect(text).not.toContain("missing");
    }
  });
});

describe("the construction a bank question is about", () => {
  /**
   * Every question matched, each one read by a person against its task. When a new question or phrase changes this list,
   * read the new match before adding it: for a theory question the task's title is seen while the answer is being written.
   */
  const READ: Record<string, number[]> = {
    "perpendicular-bisector": [1, 4, 5, 10, 11, 19, 21, 23, 29, 33, 40, 50],
    "angle-bisector": [3, 7, 9, 12, 14, 15, 18, 20, 22, 24, 28, 31, 32, 35, 39],
  };
  /** The junior course's own questions (NERDC), on the ruler-and-compasses lesson. */
  const JUNIOR: Record<string, number[]> = {
    "perpendicular-bisector": [1, 9, 10, 11, 22],
    "angle-bisector": [4, 7],
    "angle-60": [3],
    "angle-90": [12],
    "angle-45": [13],
    "angle-120": [23],
    "triangle-three-sides": [15],
  };

  it("matches the questions we have read, and no others", () => {
    const found = [...getContentIndex().questionById.values()].flatMap((q) => {
      const task = constructionFor(q);
      return task ? [`${q.id} ${task.href.split("/").pop()}`] : [];
    });
    const list = (read: Record<string, number[]>, lesson: string) => Object.entries(read).flatMap(([task, ns]) => ns.map((n) => `sec.mathematics.${lesson}.q${String(n).padStart(3, "0")} ${task}`));
    const expected = [...list(READ, "further-algebra-geometry.constructions-and-loci"), ...list(JUNIOR, "jss-shapes-and-graphs.ruler-and-compasses")];
    expect(found.sort()).toEqual(expected.sort());
  }, 30_000);

  const ask = (stem: string, board: "WAEC" | "original" = "WAEC") => {
    const real = getContentIndex().questionById.get("sec.mathematics.further-algebra-geometry.constructions-and-loci.q001")!;
    return { subtopicId: real.subtopicId, stem, examMeta: { ...real.examMeta, board } as typeof real.examMeta };
  };

  it("reads an angle however its degrees are written, and only that angle", () => {
    for (const stem of ["Construct an angle of $60^\\circ$ at P.", "Construct an angle of $60^{\\circ}$", "Using ruler and compasses, construct an angle of 60°."])
      expect(constructionFor(ask(stem))?.title, stem).toBe("An angle of 60°");
    expect(constructionFor(ask("Construct an angle of $75^\\circ$ at P."))).toBeUndefined();
  });

  it("offers nothing when two tasks could fit, for another subtopic, or inside a longer word", () => {
    expect(constructionFor(ask("Construct an angle of 60° and an angle bisector."))).toBeUndefined();
    expect(constructionFor({ ...ask("What is an angle bisector?"), subtopicId: "sec.mathematics.algebra.linear-equations" })).toBeUndefined();
    const task = { subtopicId: ask("").subtopicId, alsoOn: [], practiceMatch: ["angle bisector"] };
    expect(constructionMatchesQuestion(task, ask("A triangle bisector"))).toBe(false);
    expect(constructionMatchesQuestion(task, ask("An $angle$ bisector"))).toBe(true);
    expect(constructionMatchesQuestion(task, ask("An angle bisector", "original"))).toBe(false);
  });
});

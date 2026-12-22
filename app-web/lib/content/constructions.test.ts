import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkConstruction } from "@/lib/domain/board/geometry/check";
import type { GeoObject } from "@/lib/domain/board/geometry/types";
import { evaluate } from "@/lib/domain/board/geometry/evaluate";
import { toPublicConstruction } from "./construction-schema";
import { constructionIssues } from "./construction-validate";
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

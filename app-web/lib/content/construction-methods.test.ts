import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkConstruction } from "@/lib/domain/board/geometry/check";
import type { GeoObject, Radius } from "@/lib/domain/board/geometry/types";
import { subtopicForClass } from "./constructions";
import { loadConstructions } from "./constructions-load";

/** The angle, ratio and tangent tasks: every honest method passes, and what only looks right does not. */
const { constructions } = loadConstructions(path.join(process.cwd(), "content"));
const task = (slug: string) => constructions.find((c) => c.id.endsWith(`.${slug}`))!;
const check = (slug: string, drawn: GeoObject[]) => checkConstruction([...task(slug).start, ...drawn], task(slug).goal);
const says = (slug: string, drawn: GeoObject[]) => check(slug, drawn).targets.find((t) => t.say)?.say;

const arc = (id: string, c: string, r: number | Radius): GeoObject => ({ id, k: "arc", c, r: typeof r === "number" ? { len: r } : r });
const meet = (id: string, a: string, b: string, n: 0 | 1): GeoObject => ({ id, k: "meet", a, b, n });
const ray = (id: string, a: string, b: string): GeoObject => ({ id, k: "ray", a, b });
const dot = (id: string, x: number, y: number): GeoObject => ({ id, k: "point", x, y });
const sixty = [arc("c1", "A", 3), meet("D", "AB", "c1", 1), arc("c2", "D", 3), meet("E", "c1", "c2", 0)];

describe("an angle of 120°", () => {
  it("may be made as 60° on the line carried on", () => {
    const drawn = [ray("back", "B", "A"), arc("c1", "A", 2), meet("D", "back", "c1", 1), arc("c2", "D", 2), meet("E", "c1", "c2", 1), ray("m", "A", "E")];
    expect(check("angle-120", drawn).status).toBe("done");
  });
  it("is not 60°, and says one more step is needed", () => {
    expect(check("angle-120", [...sixty, ray("m", "A", "E")]).status).toBe("not-yet");
    expect(says("angle-120", [...sixty, ray("m", "A", "E")])).toContain("Take another step");
  });
  it("is not a dot in the right place", () => {
    expect(check("angle-120", [dot("F", -1 + 3 * Math.cos((2 * Math.PI) / 3), -1.5 + 3 * Math.sin((2 * Math.PI) / 3)), ray("m", "A", "F")]).status).toBe("by-eye");
  });
});

it("60° is not passed by the 120° mark, one step too far", () => {
  const drawn = [...sixty, arc("c3", "E", 3), meet("F", "c1", "c3", 0), ray("m", "A", "F")];
  expect(check("angle-60", drawn).status).toBe("not-yet");
});

describe("an angle of 15°", () => {
  it("may use new widths for each bisecting", () => {
    const drawn = [
      ...sixty, arc("d1", "D", 2), arc("d2", "E", 2), meet("F", "d1", "d2", 1), ray("n", "A", "F"),
      arc("e0", "A", 4), meet("G", "n", "e0", 1), meet("H", "AB", "e0", 1), arc("e1", "G", 2.5), arc("e2", "H", 2.5), meet("K", "e1", "e2", 0), { id: "m", k: "line", a: "A", b: "K" } as GeoObject,
    ];
    expect(check("angle-15", drawn).status).toBe("done");
  });
  it("is not passed by stopping at 30°", () => {
    expect(says("angle-15", [...sixty, arc("c3", "E", 3), meet("F", "c2", "c3", 1), ray("m", "A", "F")])).toContain("bisect the 30°");
  });
});

describe("copying an angle", () => {
  const copy = (gap: number | Radius, side: 0 | 1) => [
    arc("c1", "O", 2), meet("C", "OP", "c1", 1), meet("D", "OQ", "c1", 1), arc("c2", "A", 2), meet("E", "AB", "c2", 1), arc("c3", "E", gap), meet("F", "c2", "c3", side), ray("m", "A", "F"),
  ];
  it("works above or below the line, with the gap taken from the angle", () => {
    expect(check("copy-angle", copy({ from: "C", to: "D" }, 0)).status).toBe("done");
    expect(check("copy-angle", copy({ from: "D", to: "C" }, 1)).status).toBe("done");
  });
  it("sees a gap that was only measured to look the same", () => {
    const angle = Math.atan2(3.1, 2.6);
    expect(check("copy-angle", copy(2 * 2 * Math.sin(angle / 2), 0)).status).toBe("by-eye");
  });
  it("says what to look at when the width was not changed for the gap", () => {
    expect(says("copy-angle", copy(2, 0))).toContain("Set the compasses to the gap");
  });
});

describe("dividing a line in a ratio", () => {
  /** Steps of one width along a slanting line from a point, n of them. */
  const steps = (line: string, from: string, n: number, id: string) =>
    Array.from({ length: n }, (_, i) => [arc(`${id}c${i + 1}`, i ? `${id}${i}` : from, 1.2), meet(`${id}${i + 1}`, line, `${id}c${i + 1}`, 1)]).flat();
  it("may use steps on two parallel lines, 2 one way and 3 the other", () => {
    const drawn: GeoObject[] = [
      dot("C", -1, 2), ray("n", "A", "C"), ...steps("n", "A", 2, "p"),
      { id: "par", k: "parallel", p: "B", l: "n" }, arc("q", "B", 3.6), meet("Q", "par", "q", 0), { id: "z", k: "segment", a: "p2", b: "Q" }, meet("X", "AB", "z", 0),
    ];
    expect(check("divide-line", drawn).status).toBe("done");
  });
  it("is not passed from the wrong end, by measuring, or by a point slid along the line", () => {
    const wrong: GeoObject[] = [dot("C", 2, 2), ray("n", "A", "C"), ...steps("n", "A", 5, "p"), { id: "j", k: "segment", a: "p5", b: "B" }, { id: "k", k: "parallel", p: "p3", l: "j" }, meet("X", "AB", "k", 0)];
    expect(says("divide-line", wrong)).toContain("2 + 3 = 5");
    expect(check("divide-line", [arc("a", "A", 3.2), meet("X", "AB", "a", 1)]).status).toBe("by-eye");
    expect(check("divide-line", [{ id: "X", k: "on", of: "AB", t: 3.2 }]).status).toBe("by-eye");
  });
});

describe("tangents from a point", () => {
  const finish = (r: number): GeoObject[] => [
    arc("a", "O", r), arc("b", "P", r), meet("I", "a", "b", 0), meet("J", "a", "b", 1), { id: "l", k: "line", a: "I", b: "J" }, { id: "op", k: "segment", a: "O", b: "P" }, meet("M", "op", "l", 0),
    arc("s", "M", { from: "M", to: "O" }), meet("T", "s", "c", 0), meet("S", "s", "c", 1),
  ];
  const [t, u]: GeoObject[] = [{ id: "t", k: "segment", a: "P", b: "T" }, ray("u", "P", "S")];
  it("may stop at the circle or run past it, with any width of arc", () => {
    for (const r of [4.2, 6]) expect(check("tangents-from-point", [...finish(r), t!, u!]).status).toBe("done");
  });
  it("wants both, and the same one drawn twice is still one", () => {
    expect(check("tangents-from-point", [...finish(5), t!]).status).toBe("not-yet");
    expect(says("tangents-from-point", [...finish(5), t!, ray("again", "P", "T")])).toContain("There is a second one");
  });
  it("sees a line slid until it seems to touch", () => {
    const at = Math.atan2(0.5, 7.5) + Math.acos(2.5 / Math.hypot(7.5, 0.5));
    const slid: GeoObject[] = [{ id: "g", k: "on", of: "c", t: at }, ray("t", "P", "g")];
    expect(check("tangents-from-point", slid).status).toBe("by-eye");
  });
});

it("a finish counts on the lesson the student's own class has been taught", () => {
  expect(subtopicForClass(task("angle-60"), "JSS2")).toBe("sec.mathematics.jss-shapes-and-graphs.ruler-and-compasses");
  expect(subtopicForClass(task("angle-60"), "SS3")).toBe("sec.mathematics.further-algebra-geometry.constructions-and-loci");
  // SS1 has angles, and not yet constructions and loci.
  expect(subtopicForClass(task("angle-60"), "SS1")).toMatch(/^sec\.mathematics\.geometry\./);
}, 30_000);

import { describe, expect, it } from "vitest";
import { addObject, dependentsOf, movePoint, nextLabel, removeObjects, structureProblem } from "./build";
import { checkConstruction, type Target } from "./check";
import { asPoint, evaluate } from "./evaluate";
import { measure } from "./relations";
import { objectAt, snapAt } from "./snap";
import type { GeoObject } from "./types";

const A: GeoObject = { id: "A", k: "point", x: 0, y: 0, label: "A", given: true };
const B: GeoObject = { id: "B", k: "point", x: 6, y: 0, label: "B", given: true };
const AB: GeoObject = { id: "AB", k: "segment", a: "A", b: "B", given: true };
const given = [A, B, AB];

const bisector: Target[] = [
  {
    as: "m",
    find: "line",
    what: "a line that cuts AB in half at right angles",
    must: [
      { rel: "perpendicular", args: ["m", "AB"], missing: "not at right angles" },
      { rel: "halves", args: ["m", "A", "B"], missing: "not through the middle" },
    ],
  },
];

/** Arcs of the given widths from A and B, a line through where they cross. */
const withArcs = (ra: number, rb: number): GeoObject[] => [
  ...given,
  { id: "c1", k: "arc", c: "A", r: { len: ra } },
  { id: "c2", k: "arc", c: "B", r: { len: rb } },
  { id: "P", k: "meet", a: "c1", b: "c2", n: 0 },
  { id: "Q", k: "meet", a: "c1", b: "c2", n: 1 },
  { id: "l", k: "line", a: "P", b: "Q" },
];

describe("evaluate", () => {
  const cases: Array<[string, GeoObject, [number, number] | null]> = [
    ["a midpoint", { id: "t", k: "mid", a: "A", b: "B" }, [3, 0]],
    ["a glider, kept on its segment", { id: "t", k: "on", of: "AB", t: 9 }, [6, 0]],
    ["the left crossing of two arcs", { id: "t", k: "meet", a: "c1", b: "c2", n: 0 }, [3, 4]],
    ["the right one", { id: "t", k: "meet", a: "c1", b: "c2", n: 1 }, [3, -4]],
    ["a line meeting a circle, second along the line", { id: "t", k: "meet", a: "AB", b: "c1", n: 1 }, [5, 0]],
    ["a crossing off the end of the segment", { id: "t", k: "meet", a: "AB", b: "c1", n: 0 }, null],
  ];
  it.each(cases)("places %s", (_name, object, want) => {
    const p = asPoint(evaluate([...withArcs(5, 5), object]).get("t"));
    if (!want) return expect(p).toBeNull();
    expect(p?.x).toBeCloseTo(want[0], 9);
    expect(p?.y).toBeCloseTo(want[1], 9);
  });

  it("follows a drag through everything built on the point", () => {
    const moved = movePoint(withArcs(5, 5), "B", 0, 6);
    const p = asPoint(evaluate(moved).get("P"));
    expect(p?.x).toBeCloseTo(-4, 9);
    expect(p?.y).toBeCloseTo(3, 9);
  });

  it("lets things vanish when arcs no longer meet, and come back", () => {
    const far = movePoint(withArcs(5, 5), "B", 20, 0);
    expect(evaluate(far).get("l")).toBeNull();
    expect(evaluate(movePoint(far, "B", 6, 0)).get("l")).not.toBeNull();
  });
});

describe("relations", () => {
  const shapes = evaluate([
    ...given,
    { id: "C", k: "point", x: 0, y: 6 },
    { id: "AC", k: "segment", a: "A", b: "C" },
    { id: "D", k: "point", x: 5, y: 5 },
    { id: "AD", k: "ray", a: "A", b: "D" },
    { id: "o", k: "circle", c: "A", p: "B" },
  ]);
  it.each([
    [{ rel: "perpendicular" as const, args: ["AB", "AC"] }, 0],
    [{ rel: "perpendicular" as const, args: ["AB", "AD"] }, 45],
    [{ rel: "angle" as const, args: ["AD", "AB"], value: 45 }, 0],
    [{ rel: "bisects" as const, args: ["AD", "B", "A", "C"] }, 0],
    [{ rel: "distance" as const, args: ["A", "B"], value: 5 }, 1],
    [{ rel: "passes" as const, args: ["o", "C"] }, 0],
    [{ rel: "touches" as const, args: ["o", "AB"] }, 6],
    [{ rel: "joins" as const, args: ["AB", "A", "B"] }, 0],
  ])("measures %j", (relation, off) => {
    expect(measure(relation, shapes)).toBeCloseTo(off, 6);
  });
});

describe("checkConstruction", () => {
  it("passes equal arcs, whatever their width, and shows moves it survived", () => {
    for (const r of [3.6, 5, 7]) {
      const result = checkConstruction(withArcs(r, r), bisector);
      expect(result.status).toBe("done");
      expect(result.moves.length).toBeGreaterThan(0);
    }
  });

  it("does not pass unequal arcs, and says which fact is missing", () => {
    const result = checkConstruction(withArcs(5, 4), bisector);
    expect(result.status).toBe("not-yet");
    expect(result.targets[0]).toMatchObject({ state: "missing", say: "not through the middle" });
  });

  it("catches a perfect line drawn by eye, because it comes apart when A and B move", () => {
    const byEye: GeoObject[] = [...given, { id: "x", k: "point", x: 3, y: 0 }, { id: "y", k: "point", x: 3, y: 4 }, { id: "l", k: "line", a: "x", b: "y" }];
    const result = checkConstruction(byEye, bisector);
    expect(result.status).toBe("by-eye");
    expect(result.moves).toHaveLength(1);
  });

  it("catches arcs that are nearly, not exactly, the same width", () => {
    expect(checkConstruction(withArcs(5, 5.05), bisector).status).toBe("by-eye");
  });

  it("is not fooled by extra lines", () => {
    const extra: GeoObject[] = [...withArcs(5, 5), { id: "z", k: "point", x: 1, y: 5 }, { id: "zz", k: "line", a: "A", b: "z" }];
    expect(checkConstruction(extra, bisector).status).toBe("done");
  });

  it("says when nothing has been drawn", () => {
    expect(checkConstruction(given, bisector).status).toBe("empty");
  });
});

describe("building", () => {
  it("names points with the next free letter and never makes the same crossing twice", () => {
    const first = addObject(withArcs(5, 5), { k: "meet", a: "c1", b: "c2", n: 0 });
    expect(first.id).toBe("P");
    expect(nextLabel(given)).toBe("C");
  });

  it("removes what depends on a removed object, but never the task's own", () => {
    expect([...dependentsOf(withArcs(5, 5), "c1")].sort()).toEqual(["P", "Q", "l"]);
    expect(removeObjects(withArcs(5, 5), ["c1", "A"]).map((o) => o.id)).toEqual(["A", "B", "AB", "c2"]);
  });

  it.each<[string, GeoObject[], boolean]>([
    ["a sound drawing", withArcs(5, 5), true],
    ["something built on a later object", [{ id: "s", k: "segment", a: "A", b: "B" }, A, B], false],
    ["a line through a line", [...given, { id: "s", k: "segment", a: "A", b: "AB" }], false],
    ["a crossing of points", [...given, { id: "s", k: "meet", a: "A", b: "B", n: 0 }], false],
  ])("checks the structure of %s", (_name, objects, ok) => {
    expect(structureProblem(objects) === null).toBe(ok);
  });
});

describe("snapping", () => {
  const objects = withArcs(5, 5).slice(0, 5);
  const shapes = evaluate(objects);
  it.each([
    ["a point", 0.1, 0.1, "point"],
    ["a crossing", 3.05, 4.05, "meet"],
    ["a line", 3, 0.1, "on"],
    ["paper", 3, 1.5, "free"],
  ])("finds %s", (_name, x, y, kind) => {
    expect(snapAt(objects, shapes, x, y, 0.3).kind).toBe(kind);
  });
  it("picks points over the lines under them", () => {
    expect(objectAt(objects, shapes, 0.05, 0, 0.3)?.id).toBe("A");
  });
});

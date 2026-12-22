import { describe, expect, it } from "vitest";
import { boxOf, boxOfAll, hits, itemsIn, moveItems, resizeItems, rubOut } from "./edit";
import { boardDocSchema } from "./schema";
import { outline, pressureFromSpeed, pushPoint, thin } from "./stroke";
import { emptyDoc, type BoardItem } from "./types";
import { fit, toPaper, toScreen, zoomAt } from "./view";

const pen = (id: string, ...xy: number[]): BoardItem => ({ id, k: "pen", ink: "ink", w: 0.08, pts: xy.flatMap((v, i) => (i % 2 ? [v, 0.5] : [v])) });
const line: BoardItem = { id: "l", k: "line", ink: "blue", w: 0.08, a: { x: 0, y: 0 }, b: { x: 4, y: 0 } };
const rect: BoardItem = { id: "r", k: "rect", ink: "red", w: 0.08, a: { x: 0, y: 0 }, b: { x: 4, y: 2 } };
const text: BoardItem = { id: "t", k: "text", ink: "ink", at: { x: 1, y: 1 }, text: "Hello", size: 0.6, box: { w: 2, h: 0.6 } };

describe("strokes", () => {
  it("eases toward the pointer", () => {
    expect(pushPoint([0, 0, 0.5], 1, 0, 0.5, 0.5).slice(3, 5)).toEqual([0.5, 0]);
  });
  it("is thinner the faster it goes", () => {
    expect(pressureFromSpeed(1)).toBeGreaterThan(pressureFromSpeed(6));
  });
  it("thins a straight run to its ends but keeps a corner", () => {
    const straight = Array.from({ length: 20 }, (_, i) => [i, 0, 0.5]).flat();
    expect(thin(straight, 0.01)).toHaveLength(6);
    expect(thin([...straight, 19, 5, 0.5], 0.01)).toHaveLength(9);
  });
  it("gives a line a body on both sides, and a dot none", () => {
    const body = outline([0, 0, 0.5, 1, 0, 0.5, 2, 0, 0.5], 0.2);
    const ys = body.filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys)).toBeCloseTo(0.1, 3);
    expect(Math.min(...ys)).toBeCloseTo(-0.1, 3);
    expect(outline([0, 0, 0.5], 0.2)).toEqual([]);
  });
});

describe("picking up and changing", () => {
  it.each([
    [line, 2, 0.1, true],
    [line, 2, 1, false],
    [rect, 0.05, 1, true],
    [rect, 2, 1, false],
    [text, 2, 0.8, true],
    [pen("p", 0, 0, 3, 3), 1.5, 1.6, true],
  ])("hit test %#", (item, x, y, want) => expect(hits(item, { x, y }, 0.15)).toBe(want));

  it("takes only what is wholly inside a box", () => {
    expect(itemsIn([line, rect, text], { minX: -1, maxX: 5, minY: -1, maxY: 1.5 }).map((i) => i.id)).toEqual(["l", "t"]);
  });

  it("moves and sizes from the corner opposite the anchor", () => {
    const [moved] = moveItems([line], new Set(["l"]), 1, 2);
    expect(boxOf(moved!)).toMatchObject({ minX: 1, maxX: 5, minY: 2 });
    const [grown] = resizeItems([rect], new Set(["r"]), boxOf(rect), "ne", { x: 8, y: 4 });
    expect(boxOf(grown!)).toEqual({ minX: 0, minY: 0, maxX: 8, maxY: 4 });
    const [label] = resizeItems([text], new Set(["t"]), boxOf(text), "se", { x: 5, y: 0.4 });
    expect(label).toMatchObject({ size: 1.2, box: { w: 4, h: 1.2 } });
  });

  it("rubs out the part of a stroke under the rubber, and a shape whole", () => {
    let n = 0;
    const id = () => `n${(n += 1)}`;
    const left = rubOut([pen("p", 0, 0, 4, 0), line], { x: 2, y: 0 }, 0.3, id);
    expect(left.map((i) => i.id)).toEqual(["p", "n1"]);
    expect(boxOfAll(left)?.maxX).toBeGreaterThan(3.9);
    const untouched = [pen("p", 0, 0, 4, 0)];
    expect(rubOut(untouched, { x: 2, y: 3 }, 0.3, id)).toBe(untouched);
  });
});

describe("the view", () => {
  const size = { w: 800, h: 600 };
  it("goes to the screen and back", () => {
    const view = { cx: 2, cy: -1, scale: 50 };
    const p = toPaper(view, size, toScreen(view, size, { x: 3.3, y: 1.2 }));
    expect(p.x).toBeCloseTo(3.3);
    expect(p.y).toBeCloseTo(1.2);
  });
  it("keeps the paper under the pointer when zooming", () => {
    const view = { cx: 0, cy: 0, scale: 40 };
    const at = { x: 100, y: 500 };
    const before = toPaper(view, size, at);
    const after = toPaper(zoomAt(view, size, at, 1.7), size, at);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
  it("fits a box inside its margins", () => {
    const view = fit({ minX: 0, maxX: 40, minY: 0, maxY: 10 }, size);
    expect(toScreen(view, size, { x: 0, y: 0 }).x).toBeGreaterThanOrEqual(47);
  });
});

describe("the saved shape", () => {
  it("takes a drawing and refuses a broken one", () => {
    const doc = { ...emptyDoc(), items: [line, rect, text, pen("p", 0, 0, 1, 1)] };
    expect(boardDocSchema.safeParse(doc).success).toBe(true);
    expect(boardDocSchema.safeParse({ ...doc, items: [{ ...line, a: { x: NaN, y: 0 } }] }).success).toBe(false);
    expect(boardDocSchema.safeParse({ ...doc, geo: [{ id: "s", k: "segment", a: "A", b: "B" }] }).success).toBe(false);
    expect(boardDocSchema.safeParse({ ...doc, paper: "wall" }).success).toBe(false);
  });
});

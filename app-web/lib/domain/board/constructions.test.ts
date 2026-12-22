import { describe, expect, it } from "vitest";
import { readConstructions, stepObjects, withFinish, withFreshStart, withStepSeen, withTrueStart } from "./constructions";
import type { GeoObject } from "./geometry/types";

const A: GeoObject = { id: "A", k: "point", x: 0, y: 0, given: true };
const B: GeoObject = { id: "B", k: "point", x: 6, y: 0, given: true };
const AB: GeoObject = { id: "AB", k: "segment", a: "A", b: "B", given: true };

describe("construction records", () => {
  it("counts once, when some of it was done alone", () => {
    const first = withFinish({}, "t", 4, "2026-12-22");
    expect(first).toMatchObject({ counts: true, guided: false });
    expect(withFinish(first.state, "t", 4, "2026-12-23")).toMatchObject({ counts: false, state: { t: { doneOn: "2026-12-22" } } });
  });
  it("does not count with every step shown, but does after a fresh start", () => {
    let state = {};
    for (let i = 1; i <= 4; i += 1) state = withStepSeen(state, "t", i);
    const guided = withFinish(state, "t", 4, "2026-12-22");
    expect(guided).toMatchObject({ counts: false, guided: true });
    expect(withFinish(withFreshStart(guided.state, "t"), "t", 4, "2026-12-22").counts).toBe(true);
  });
  it("reads only what it knows", () => {
    expect(readConstructions({ a: { steps: 2, doneOn: "2026-12-22", x: 1 }, b: 4, c: { steps: -1 } })).toEqual({ a: { steps: 2, doneOn: "2026-12-22" }, c: { steps: 0 } });
    expect(readConstructions(null)).toEqual({});
  });
});

describe("the starting drawing", () => {
  it("comes from the task, with only its points' places from the browser", () => {
    const sent: GeoObject[] = [{ ...A, x: 1 }, { ...B, k: "point", y: 2 }, { id: "AB", k: "segment", a: "A", b: "A" }, { id: "g1", k: "point", x: 9, y: 9, given: true }];
    const true_ = withTrueStart([A, B, AB], sent);
    expect(true_[0]).toMatchObject({ x: 1 });
    expect(true_[2]).toEqual(AB);
    expect(true_[3]).toEqual({ id: "g1", k: "point", x: 9, y: 9 });
  });
  it("shows a step with everything it stands on", () => {
    const solution: GeoObject[] = [A, B, AB, { id: "c", k: "arc", c: "A", r: { len: 4 } }, { id: "d", k: "arc", c: "B", r: { len: 4 } }, { id: "P", k: "meet", a: "c", b: "d", n: 0 }];
    expect(stepObjects(solution, [A, B, AB], ["P"]).map((o) => o.id)).toEqual(["c", "d", "P"]);
  });
});

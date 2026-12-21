import { describe, expect, it } from "vitest";
import { appendEvents, progressEvents, viewEvent } from "./events";
import { EVENT_CAP, type MockEvent } from "./types";

const T = "2026-12-01T09:10:00.000Z";

describe("progressEvents", () => {
  it("records a first answer, a change and nothing for an unchanged answer", () => {
    const events = progressEvents({ answers: { q1: "a", q2: "b" }, flagged: [] }, { answers: { q1: "a", q2: "c", q3: "d" }, flagged: [] }, T);
    expect(events).toEqual([
      { t: T, q: "q2", e: "change", opt: "c" },
      { t: T, q: "q3", e: "answer", opt: "d" },
    ]);
  });

  it("records flags and unflags", () => {
    const events = progressEvents({ answers: {}, flagged: ["q1"] }, { answers: {}, flagged: ["q2"] }, T);
    expect(events).toEqual([
      { t: T, q: "q2", e: "flag" },
      { t: T, q: "q1", e: "unflag" },
    ]);
  });

  it("does not treat a missing answer as a decision", () => {
    expect(progressEvents({ answers: { q1: "a" }, flagged: [] }, { answers: {}, flagged: [] }, T)).toEqual([]);
  });

  it("stamps every event with the time it is given, never one from the answers", () => {
    const events = progressEvents({ answers: {}, flagged: [] }, { answers: { q1: "a" }, flagged: ["q1"] }, T);
    expect(events.every((e) => e.t === T)).toBe(true);
  });
});

describe("viewEvent", () => {
  it("adds a view when the question on screen changes", () => {
    expect(viewEvent([], "q1", T)).toEqual({ t: T, q: "q1", e: "view" });
    expect(viewEvent([{ t: T, q: "q1", e: "view" }], "q2", T)).toEqual({ t: T, q: "q2", e: "view" });
  });

  it("ignores a repeat ping for the question already on screen, even after answers", () => {
    const trail: MockEvent[] = [
      { t: T, q: "q1", e: "view" },
      { t: T, q: "q1", e: "answer", opt: "a" },
    ];
    expect(viewEvent(trail, "q1", T)).toBeNull();
  });
});

describe("appendEvents", () => {
  it("starts a trail for an old session with none", () => {
    expect(appendEvents(undefined, [{ t: T, q: "q1", e: "view" }])).toHaveLength(1);
  });

  it("stops at the cap", () => {
    const full = Array.from({ length: EVENT_CAP - 1 }, (): MockEvent => ({ t: T, q: "q1", e: "view" }));
    const add: MockEvent[] = [
      { t: T, q: "q2", e: "view" },
      { t: T, q: "q3", e: "view" },
    ];
    const next = appendEvents(full, add);
    expect(next).toHaveLength(EVENT_CAP);
    expect(next[EVENT_CAP - 1].q).toBe("q2");
    expect(appendEvents(next, add)).toHaveLength(EVENT_CAP);
  });

  it("does not change the trail it was given", () => {
    const base: MockEvent[] = [];
    appendEvents(base, [{ t: T, q: "q1", e: "view" }]);
    expect(base).toEqual([]);
  });
});

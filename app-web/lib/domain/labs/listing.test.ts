import { describe, expect, it } from "vitest";
import { groupLabs, lastBegun, unfinishedFirst } from "./listing";
import type { LabAttempt, LabState } from "./types";

const lab = (id: string, title: string, ...subtopicIds: string[]) => ({ id, title, subtopicIds });
const LABS = [
  lab("bridge", "Metre bridge", "sec.x.electricity.networks", "sec.x.electricity.ohm"),
  lab("lens", "Converging lens", "sec.x.light.lenses"),
  lab("ohm", "Ohm's law", "sec.x.electricity.ohm"),
  lab("series", "In series", "sec.x.electricity.networks"),
  lab("odd", "Something else", "sec.x.gone.lesson"),
];
const TOPICS = [
  { id: "sec.x.electricity", name: "Electricity", order: 5, subtopics: [{ id: "sec.x.electricity.ohm" }, { id: "sec.x.electricity.networks" }] },
  { id: "sec.x.light", name: "Light", order: 2, subtopics: [{ id: "sec.x.light.lenses" }] },
  { id: "sec.x.waves", name: "Waves", order: 1, subtopics: [] },
];
const attempt = (labId: string, percent: number) => ({ labId, percent }) as LabAttempt;
const state: LabState = {
  active: { series: { labId: "series", seed: 1, startedAt: "2026-12-01T10:00:00Z" }, bridge: { labId: "bridge", seed: 2, startedAt: "2026-12-03T10:00:00Z" } },
  attempts: [attempt("lens", 60), attempt("lens", 82), attempt("bridge", 71)],
};

describe("the practicals list", () => {
  it("groups by topic in teaching order, and by lesson inside a topic", () => {
    const groups = groupLabs(LABS, state, TOPICS);
    expect(groups.map((g) => [g.name, g.entries.map((e) => e.lab.id)])).toEqual([
      ["Light", ["lens"]],
      ["Electricity", ["ohm", "series", "bridge"]],
      ["More practicals", ["odd"]],
    ]);
  });

  it("says where the student is with each, and keeps the best of one begun again", () => {
    const [light, electricity] = groupLabs(LABS, state, TOPICS);
    expect(light.entries[0]).toMatchObject({ progress: "done", best: 82 });
    expect(light.done).toBe(true);
    expect(electricity.entries.map((e) => [e.progress, e.best])).toEqual([["new", null], ["active", null], ["active", 71]]);
    expect(electricity.done).toBe(false);
  });

  it("puts unfinished practicals first on a topic page", () => {
    expect(unfinishedFirst(LABS, state).map((e) => e.lab.id)).toEqual(["series", "bridge", "ohm", "odd", "lens"]);
  });

  it("goes back to the one begun last", () => {
    expect(lastBegun(LABS, state)?.id).toBe("bridge");
    expect(lastBegun(LABS, { active: {}, attempts: [] })).toBeNull();
  });
});

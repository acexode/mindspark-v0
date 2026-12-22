import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { challengeSchema } from "./challenge-schema";
import { challengeIssues } from "./challenge-validate";

/** The contract's refusals: each test breaks one rule in a copy of a real challenge and expects it named. */
const raw = JSON.parse(readFileSync(path.join(process.cwd(), "content/challenges/sec/tiling-a-room.json"), "utf-8")) as Record<string, unknown>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- test fixtures are edited freely
const copy = (): Json => structuredClone(raw) as Json;
const messages = (data: unknown): string[] => {
  const result = challengeSchema.safeParse(data);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};
const parsed = () => challengeSchema.parse(copy());

describe("challenge schema", () => {
  it("accepts a written challenge", () => {
    expect(messages(copy())).toEqual([]);
  });

  it("refuses an id that does not start with its level", () => {
    const c = copy();
    c.level = "ug";
    expect(messages(c)).toContain("id must start with the level then .challenge.");
  });

  it("refuses stages out of order", () => {
    const c = copy();
    c.stages[1].id = "s3";
    expect(messages(c).join()).toMatch(/Stage 2 must have id s2/);
  });

  it("refuses an unknown unit and a unit list without the answer's unit", () => {
    const c = copy();
    c.stages[0].unit = "furlong";
    expect(messages(c).length).toBeGreaterThan(0);
    const d = copy();
    d.stages[3].units = ["kNGN", "mNGN"];
    expect(messages(d)).toContain("units must include the answer's unit");
  });

  it("refuses a choice stage with one defensible option, or a top option short of reasons", () => {
    const c = copy();
    const choice = c.stages[5];
    choice.options[1].score = 2;
    expect(messages(c)).toContain("A choice stage needs at least two defensible options scoring 3");
    const d = copy();
    d.stages[5].reasons = d.stages[5].reasons.map((r: Json) => ({ ...r, supports: r.supports.filter((o: string) => o !== "b") }));
    expect(messages(d).join()).toMatch(/Option b scores 3 but has fewer than 2 supporting reasons/);
  });

  it("refuses a reason that backs an option that does not exist", () => {
    const c = copy();
    c.stages[5].reasons[3].supports = ["d"];
    expect(messages(c)).toContain("A reason supports an option that does not exist");
  });

  it("refuses a dollar sign used for money: it is the maths marker", () => {
    const c = copy();
    c.title = "Tiling a room for $200";
    const challenge = challengeSchema.parse(c);
    expect(challengeIssues(challenge, () => true, () => true).join()).toMatch(/title/);
  });
});

describe("challenge validator", () => {
  it("passes a written challenge", () => {
    expect(challengeIssues(parsed(), () => true, () => true)).toEqual([]);
  });

  it("names a missing drawing", () => {
    expect(challengeIssues(parsed(), () => true, () => false)).toEqual(["scenario.image: file not found: public/challenges/tiling-floor-plan.svg"]);
  });

  it("names an unknown subtopic and one from the other level", () => {
    const c = copy();
    c.stages[0].conceptIds = ["ug.civil-engineering.structures.beams"];
    const issues = challengeIssues(challengeSchema.parse(c), (id) => id.startsWith("ug.") || id.startsWith("sec."), () => true);
    expect(issues).toContain("s1: subtopic ug.civil-engineering.structures.beams is not at level sec");
    const unknown = challengeIssues(parsed(), () => false, () => true);
    expect(unknown.some((m) => m.startsWith("s1: unknown subtopic"))).toBe(true);
  });

  it("names a count without a noun and units that measure different things", () => {
    const c = copy();
    delete c.stages[1].noun;
    c.stages[3].units = ["NGN", "kNGN", "m2"];
    const issues = challengeIssues(challengeSchema.parse(c), () => true, () => true);
    expect(issues).toContain('s2: a count needs a noun ("cartons")');
    expect(issues).toContain("s4: unit m2 does not measure the same thing as NGN");
  });
});

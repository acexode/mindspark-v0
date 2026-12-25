import { describe, expect, it } from "vitest";
import { getCountry } from "@/lib/content/countries";
import { readSchemes, sameScheme, schemeErrors, schemeFor, schemesProblem, uncovered, usualSchemes } from "./scheme";
import { resultsTodo } from "./todo";

const levels = getCountry("NG").classes.map((c) => c.id);
let n = 0;
const id = () => `new${(n += 1)}`;
const usual = () => usualSchemes(getCountry("NG").results, levels, id);

describe("how a school marks", () => {
  it("starts from ways that need nothing changed", () => {
    for (const s of usual()) expect(schemeErrors(s, levels)).toEqual({});
    expect(schemesProblem(usual(), (l) => l)).toBeNull();
  });

  it("says which line is wrong and what to do", () => {
    const [s] = usual() as [ReturnType<typeof usual>[number]];
    expect(schemeErrors({ ...s, parts: s.parts.slice(0, 2) }, levels).parts).toBe("The parts add up to 40. They must add up to 100.");
    expect(schemeErrors({ ...s, parts: [{ ...s.parts[0]!, name: "Exam" }, ...s.parts.slice(1)] }, levels).parts).toMatch(/Two parts are called Exam/);
    expect(schemeErrors({ ...s, parts: [{ ...s.parts[0]!, max: 20.5 }, ...s.parts.slice(1)] }, levels)["parts.0"]).toMatch(/whole number/);
    expect(schemeErrors({ ...s, bands: [s.bands[0]!, { ...s.bands[1]!, min: 80 }, ...s.bands.slice(2)] }, levels)["bands.1"]).toBe("B must start lower than A, which starts at 70.");
    expect(schemeErrors({ ...s, bands: s.bands.slice(0, -1) }, levels).bands).toMatch(/start at 0/);
    expect(schemeErrors({ ...s, levels: [] }, levels).levels).toMatch(/at least one class/);
    expect(schemeErrors({ ...s, name: "" }, levels).name).toBeDefined();
  });

  it("marks a class one way", () => {
    const [a, b] = usual() as [ReturnType<typeof usual>[number], ReturnType<typeof usual>[number]];
    expect(schemesProblem([a, { ...b, levels: [...b.levels, a.levels[0]!] }], (l) => l)).toMatch(/is in two groups/);
    expect(schemesProblem([a, { ...b, name: a.name.toUpperCase() }], (l) => l)).toMatch(/Two groups are called/);
    expect(uncovered([a], levels)).toEqual(b.levels);
    expect(schemeFor([a, b], b.levels[0]!)).toBe(b);
  });

  it("reads ratings under headings, drops a heading with nothing under it, and leaves none without one", () => {
    const [s] = usual() as [ReturnType<typeof usual>[number]];
    const [a, b] = s.ratings as [(typeof s.ratings)[number], (typeof s.ratings)[number]];
    const sent = { ...s, ratingGroups: [{ key: "x", name: " Skills " }, { key: "y", name: "Empty" }], ratings: [{ ...a, group: "x" }, { ...b, group: "gone" }], earlierTerms: true, overall: false };
    expect(schemeErrors(sent, levels)).toEqual({});
    const [read] = readSchemes([sent], [s], id);
    expect(read!.ratingGroups).toHaveLength(1);
    expect(read!.ratingGroups![0]!.name).toBe("Skills");
    expect(new Set(read!.ratings.map((r) => r.group))).toEqual(new Set([read!.ratingGroups![0]!.key]));
    expect(read).toMatchObject({ earlierTerms: true });
    expect(read).not.toHaveProperty("overall");
    expect(schemeErrors({ ...sent, ratingGroups: [{ key: "x", name: "" }] }, levels)["ratingGroups.0"]).toMatch(/Give this heading a name/);
  });

  it("is the same way of marking whatever order the database hands its fields back in", () => {
    const [s] = usual() as [ReturnType<typeof usual>[number]];
    const turned = Object.fromEntries(Object.entries({ ...s, parts: s.parts.map((p) => Object.fromEntries(Object.entries(p).reverse())) }).reverse()) as unknown as typeof s;
    expect(sameScheme(s, turned)).toBe(true);
    expect(sameScheme(s, { ...turned, overall: true })).toBe(false);
  });

  it("keeps a part's key when it is renamed, and never lets a new one take an old one's", () => {
    const [s] = usual() as [ReturnType<typeof usual>[number]];
    const [read] = readSchemes([{ ...s, parts: [{ ...s.parts[0]!, name: "  CA   1 " }, { key: "made-up", name: "Exam", max: 60 }] }], [s], id);
    expect(read!.parts[0]).toEqual({ key: s.parts[0]!.key, name: "CA 1", max: 20 });
    expect(read!.parts[1]!.key).not.toBe("made-up");
    expect(sameScheme(s, { ...s, id: "x", name: "Other", levels: [] })).toBe(true);
    expect(sameScheme(s, { ...s, positions: !s.positions })).toBe(false);
  });
});

describe("what the school's home says", () => {
  const base = { students: 30, schemes: 2, uncovered: [], term: { name: "First term", endsOn: "2026-12-18" }, today: "2026-11-01", classes: [{ name: "SS2 Gold", stage: "marks" as const, out: 4, sheetId: "s" }] };
  const ids = (f: Partial<typeof base> & object) => resultsTodo({ ...base, ...f }).map((a) => a.id);
  it("asks for a way of marking first, and says nothing before there are students or dates", () => {
    expect(ids({ schemes: 0 })).toEqual(["scheme"]);
    expect(ids({ schemes: 0, students: 0 })).toEqual([]);
    expect(resultsTodo({ ...base, term: null })).toEqual([]);
  });
  it("chases marks only near the end of term", () => {
    expect(ids({})).toEqual([]);
    expect(ids({ today: "2026-12-10" })).toEqual(["results-late"]);
    expect(resultsTodo({ ...base, today: "2026-12-10" })[0]).toMatchObject({ title: "4 subjects still to be handed in for First term", to: "/results/s" });
  });
  it("points at what is waiting for an administrator", () => {
    const classes = (["ready", "ready", "approved", "published"] as const).map((stage, i) => ({ name: `C${i}`, stage, out: 0, sheetId: String(i) }));
    expect(resultsTodo({ ...base, classes }).map((a) => [a.title, a.to])).toEqual([["2 classes have results ready to approve", "/results"], ["C2's results are approved but not published", "/results/2"]]);
  });
});

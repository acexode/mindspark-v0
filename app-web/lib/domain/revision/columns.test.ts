import { describe, expect, it } from "vitest";
import type { RevisionSection } from "@/lib/content/revision-schema";
import { sectionWeight, splitIntoColumns } from "./columns";

const sub = "sec.physics.light-optics.lenses";
const facts = (n: number): RevisionSection => ({
  kind: "facts",
  title: `Facts ${n}`,
  items: Array.from({ length: n }, (_, i) => ({ text: `Fact number ${i} that fills about one line.`, subtopicId: sub })),
});

describe("splitIntoColumns", () => {
  it("keeps reading order and balances the two columns", () => {
    const sections = [facts(10), facts(2), facts(3), facts(5)];
    const [left, right] = splitIntoColumns(sections);
    expect([...left, ...right]).toEqual(sections);
    expect(left.map((s) => s.title)).toEqual(["Facts 10"]);
  });

  it("puts a single section in the first column", () => {
    const only = [facts(4)];
    expect(splitIntoColumns(only)).toEqual([only, []]);
  });

  it("weighs a diagram as taller than a short list", () => {
    const diagram: RevisionSection = { kind: "diagram", title: "Lens", src: "/figures/revision/physics/a.svg", alt: "A lens diagram", subtopicId: sub };
    expect(sectionWeight(diagram)).toBeGreaterThan(sectionWeight(facts(3)));
  });
});

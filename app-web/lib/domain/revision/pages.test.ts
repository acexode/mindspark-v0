import { describe, expect, it } from "vitest";
import { getContentIndex } from "@/lib/content/loader";
import type { RevisionSection } from "@/lib/content/revision-schema";
import { lastPageBreak, runsOver } from "./pages";

/** About 28n + 52 pixels tall on paper. */
const facts = (n: number): RevisionSection => ({
  kind: "facts",
  title: `Facts ${n}`,
  items: Array.from({ length: n }, () => ({ text: "A fact that fills about one line.", subtopicId: "sec.physics.light-optics.lenses" })),
});

describe("runsOver", () => {
  it("is only for a section as tall as a page's column", () => {
    expect(runsOver(facts(24))).toBe(false);
    expect(runsOver(facts(36))).toBe(true);
  });

  it("splits no section of a junior card", () => {
    const cards = [...getContentIndex().revisionByTopicId.values()].filter((c) => c.topicId.includes(".jss-"));
    expect(cards.length).toBeGreaterThan(10);
    expect(cards.flatMap((c) => c.sections.filter(runsOver).map((s) => `${c.topicId}: ${s.title}`))).toEqual([]);
  }, 60_000);
});

describe("lastPageBreak", () => {
  it("leaves a card that fits one page to the browser", () => {
    expect(lastPageBreak([facts(8), facts(8), facts(8)])).toBeNull();
  });

  it("evens out the page a longer card runs on to", () => {
    // Two tall sections fill the first page; four short ones go over, two in each column.
    expect(lastPageBreak([facts(30), facts(30), facts(12), facts(12), facts(12), facts(12)])).toBe(4);
  });

  it("does nothing for one section left over, or when the last page is nearly full", () => {
    expect(lastPageBreak([facts(30), facts(30), facts(5)])).toBeNull();
    expect(lastPageBreak([facts(30), facts(30), facts(36), facts(36)])).toBeNull();
  });
});

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildContentIndex } from "@/lib/content/loader";
import { countOptionLengths, rightOptionStandsOut } from "@/lib/content/option-length";

const FILE = path.join(process.cwd(), "tests/guards/option-length-ceilings.json");
/** A subject with no ceiling of its own (a new one, or one already put right) may have this share, never more. */
const SHARE = 0.01;

const mcq = (right: string, ...wrong: string[]) => ({
  type: "mcq" as const,
  correctOptionId: "a",
  options: [right, ...wrong].map((text, i) => ({ id: "abcd"[i], text })),
});

describe("the right answer is not given away by its length", () => {
  it("spots an explained right answer among bare wrong ones", () => {
    expect(rightOptionStandsOut(mcq("Small-scale farming, mainly to feed the household", "Farming for export", "Use of tractors", "Large farms"))).toBe(true);
    expect(rightOptionStandsOut(mcq("Farming to feed the household", "Farming for sale in export markets", "Farming with tractors", "Farming on large estates"))).toBe(false);
    expect(rightOptionStandsOut(mcq("mitosis", "cell", "gene", "gas"))).toBe(false);
  });

  // Round 15 brought every subject to nothing, bar a few where the length is the question. The ceilings only go down: after fixing a
  // subject run this file with UPDATE_OPTION_LENGTHS=1. If this fails, fix the options that `npm run content:options
  // <subject>` lists. For a ug.mbbs or ug.mce course, first bring the course database up to date: `npm run content:db:fix`.
  it("has no more of them in any subject than before", () => {
    const counts = countOptionLengths(buildContentIndex().questionById.values());
    const ceilings = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, number>;
    if (process.env.UPDATE_OPTION_LENGTHS) {
      for (const [subject, { standsOut }] of counts) if (subject in ceilings) ceilings[subject] = Math.min(ceilings[subject], standsOut.length);
      writeFileSync(FILE, `${JSON.stringify(ceilings, null, 2)}\n`);
    }
    const over = [...counts].flatMap(([subject, { written, standsOut }]) => {
      const most = ceilings[subject] ?? Math.floor(written * SHARE);
      return standsOut.length > most ? [`${subject}: ${standsOut.length}, at most ${most}`] : [];
    });
    expect(over).toEqual([]);
  });
});

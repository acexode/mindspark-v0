import { beforeAll, describe, expect, it } from "vitest";
import type { MeasurementLab } from "@/lib/content/lab-schema";
import { getLab } from "@/lib/content/labs";
import { carefulRows } from "@/tests/helpers/lab-student";
import { analysisReferences } from "./analysis";
import { asStarted, startedEarlier } from "./earlier";
import { checkReadings, cleanRows } from "./readings";
import { specFor } from "./engine-specs";

const CHANGED = ["sec.physics.lab.hookes-law", "sec.biology.lab.osmosis-potato", "sec.biology.lab.osmosis-yam"];
const LATER = ["unloading", "mean", "length", "stretch"];
const lab = (id: string) => getLab(id) as MeasurementLab;

/** The experiment as it stood before: the same file without the setting and the columns it brought. */
function before(id: string): MeasurementLab {
  const now = lab(id);
  return { ...now, setup: { ...now.setup, unload: undefined, stripLength: undefined } as unknown as MeasurementLab["setup"], table: { ...now.table, columns: now.table.columns.filter((c) => !LATER.includes(c.id)) } };
}

// Reading all the content from disk is the slow part, and not what is being tested.
beforeAll(() => void getLab(CHANGED[0]), 60_000);

describe("an attempt begun before the table gained columns", () => {
  it.each(CHANGED)("%s: a full saved table still opens, checks and gives its results", (id) => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rows = cleanRows(carefulRows(before(id), seed), before(id));
      const active = { rows };
      expect(startedEarlier(lab(id), active)).toBe(true);
      const kept = asStarted(lab(id), active);
      expect(kept.table.columns.map((c) => c.id)).toEqual(specFor(kept.setup).columns.map((c) => c.id));
      expect(checkReadings(kept, seed, cleanRows(rows, kept)).complete).toBe(true);
      const refs = analysisReferences(kept, seed, rows);
      for (const item of kept.analysis) expect(refs.values[item.id], item.id).not.toBeNull();
    }
  });

  it.each(CHANGED)("%s: one with blanks keeps its table too", (id) => {
    const blank = cleanRows([{}, {}], before(id));
    expect(startedEarlier(lab(id), { rows: blank })).toBe(true);
    expect(startedEarlier(lab(id), { rows: cleanRows(blank, asStarted(lab(id), { rows: blank })) })).toBe(true);
  });

  it.each(CHANGED)("%s: a new attempt, and one with nothing written yet, get today's table", (id) => {
    expect(asStarted(lab(id), undefined)).toBe(lab(id));
    expect(asStarted(lab(id), {})).toBe(lab(id));
    expect(asStarted(lab(id), { rows: [] })).toBe(lab(id));
    expect(asStarted(lab(id), { rows: cleanRows([{}], lab(id)) })).toBe(lab(id));
  });

  it("writes the spring's table as it was: one reading, extensions to a millimetre", () => {
    const kept = asStarted(lab(CHANGED[0]), { rows: [{ mass: 0 }] });
    expect(kept.table.columns.map((c) => [c.label, c.decimals])).toEqual([["$m$", 0], ["Load $F$", 2], ["Reading", 1], ["Extension $e$", 1]]);
  });

  it("leaves every other experiment alone", () => {
    const other = lab("sec.physics.lab.elastic-limit");
    expect(asStarted(other, { rows: [{ mass: 0 }] })).toBe(other);
  });
});

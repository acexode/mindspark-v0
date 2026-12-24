import type { MeasurementLab } from "@/lib/content/lab-schema";
import type { ActiveLab } from "./types";

/**
 * Tables that gained columns after students had begun: an attempt whose table was saved before then keeps the table it
 * was started with, so nothing already right has to be done again. A saved row always carries every column of its
 * table (blank cells as null), so a missing column means an earlier table. A new attempt gets today's.
 */
const ADDED = {
  spring: { setting: "unload", columns: ["unloading", "mean"] },
  osmosis: { setting: "stripLength", columns: ["length", "stretch"] },
} as const;

function addedColumns(lab: MeasurementLab) {
  if (lab.setup.engine === "spring" && lab.setup.unload) return ADDED.spring;
  if (lab.setup.engine === "osmosis" && lab.setup.stripLength) return ADDED.osmosis;
  return null;
}

export function startedEarlier(lab: MeasurementLab, active: Pick<ActiveLab, "rows"> | undefined): boolean {
  const added = addedColumns(lab);
  const first = active?.rows?.[0];
  return Boolean(added && first && !added.columns.some((id) => id in first));
}

/** The experiment as this attempt was started: today's, or with the later columns and their bench work left out. */
export function asStarted(lab: MeasurementLab, active: Pick<ActiveLab, "rows"> | undefined): MeasurementLab {
  const added = addedColumns(lab);
  if (!added || !startedEarlier(lab, active)) return lab;
  const later: readonly string[] = added.columns;
  return {
    ...lab,
    setup: { ...lab.setup, [added.setting]: undefined },
    table: { ...lab.table, columns: lab.table.columns.filter((c) => !later.includes(c.id)) },
  };
}

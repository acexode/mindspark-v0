"use client";

import { useState } from "react";
import type { PublicMeasurementLab } from "@/lib/content/lab-schema";
import type { LabRow } from "@/lib/domain/labs/types";
import { formatValue, parseCell } from "./use-lab-motion";

/**
 * The results table's text, as typed: one string per cell, so "0.5" can be on its way to "0.50" without being
 * rewritten. Readings from the bench are written in at the column's decimal places.
 */
export function useResultsTable(lab: PublicMeasurementLab, saved: LabRow[]) {
  const columns = lab.table.columns;
  const labels = lab.table.rows.labels;
  const emptyRow = () => columns.map(() => "");
  const [cells, setCells] = useState<string[][]>(() => {
    const count = Math.max(labels ? labels.length : lab.table.rows.min, saved.length);
    return Array.from({ length: count }, (_, r) =>
      columns.map((col) => {
        const v = saved[r]?.[col.id];
        return typeof v === "number" ? formatValue(v, col.decimals).replace("−", "-") : "";
      }),
    );
  });
  const [dirty, setDirty] = useState(false);

  const update = (next: (rows: string[][]) => string[][]) => {
    setCells(next);
    setDirty(true);
  };

  const setCell = (row: number, column: number, value: string) =>
    update((rows) => rows.map((r, i) => (i === row ? r.map((c, j) => (j === column ? value : c)) : r)));

  const addRow = () => update((rows) => (rows.length < lab.table.rows.max ? [...rows, emptyRow()] : rows));

  /** Writes bench readings into `row`, or the first row whose cells for them are empty (adding one if there is room). */
  const record = (values: Record<string, number>, row?: number) =>
    update((rows) => {
      const ids = Object.keys(values);
      const indexes = ids.map((id) => columns.findIndex((c) => c.id === id));
      let target = row ?? rows.findIndex((r) => indexes.every((i) => i < 0 || r[i].trim() === ""));
      let next = rows;
      if (target < 0 || target >= rows.length) {
        if (rows.length >= lab.table.rows.max) return rows;
        next = [...rows, emptyRow()];
        target = next.length - 1;
      }
      return next.map((r, i) =>
        i === target ? r.map((c, j) => (indexes.includes(j) ? formatValue(values[columns[j].id], columns[j].decimals).replace("−", "-") : c)) : r,
      );
    });

  const asRows = (): LabRow[] => cells.map((r) => Object.fromEntries(columns.map((col, j) => [col.id, parseCell(r[j])])));

  return { cells, dirty, setDirty, setCell, addRow, record, asRows };
}

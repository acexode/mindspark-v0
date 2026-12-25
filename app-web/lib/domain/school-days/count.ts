import type { AttendanceTotals } from "@/lib/domain/school-results/types";
import type { Register } from "./types";

/** One student's days, over whichever registers are given. A register without their name (before they joined) isn't counted. */
export function attendanceTotals(registers: ReadonlyArray<Pick<Register, "marks">>, studentId: string): AttendanceTotals {
  const totals: AttendanceTotals = { opened: 0, present: 0, late: 0, absent: 0 };
  for (const { marks } of registers) {
    const mark = marks[studentId];
    if (!mark) continue;
    totals.opened += 1;
    if (mark === "absent") totals.absent += 1;
    else totals.present += 1;
    if (mark === "late") totals.late += 1;
  }
  return totals;
}

/** One register for each day with this student on it, oldest first. Someone who changed class in the middle of a day is on two: the later one stands. */
export function daysOf<R extends Pick<Register, "day" | "marks" | "takenAt">>(registers: readonly R[], studentId: string): R[] {
  const byDay = new Map<string, R>();
  for (const r of registers) {
    if (!r.marks[studentId]) continue;
    const kept = byDay.get(r.day);
    if (!kept || kept.takenAt < r.takenAt) byDay.set(r.day, r);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

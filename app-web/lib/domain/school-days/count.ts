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

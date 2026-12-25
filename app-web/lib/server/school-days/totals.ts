import "server-only";
import { attendanceTotals, daysOf } from "@/lib/domain/school-days/count";
import type { AttendanceTotals } from "@/lib/domain/school-results/types";
import type { SchoolRepo } from "@/lib/server/schools/repo";

/**
 * Attendance for the students named, over the days from `from` to `to` (both counted), whichever classes they were in.
 * Everyone asked about is in the answer; someone on no register has all noughts.
 */
export async function attendanceFor(repo: Pick<SchoolRepo, "registers">, { studentIds, from, to }: { studentIds: readonly string[]; from: string; to: string }): Promise<Map<string, AttendanceTotals>> {
  if (studentIds.length === 0) return new Map();
  const registers = await repo.registers({ from, to });
  return new Map(studentIds.map((id) => [id, attendanceTotals(daysOf(registers, id), id)]));
}

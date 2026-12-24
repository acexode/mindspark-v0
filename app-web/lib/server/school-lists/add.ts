import "server-only";
import { MAX_ADMISSION, nameProblem, tidyName } from "@/lib/domain/school-lists/names";
import { no, type ListPass, type Outcome } from "./access";

export const MAX_AT_ONCE = 1000;
export const MAX_IN_SCHOOL = 5000;

export interface NewName {
  name: string;
  classId: string;
  admissionNo: string;
}

/** Puts names on the list, all of them or none. No account is made here. */
export async function addNames(pass: ListPass, names: readonly NewName[]): Promise<Outcome<{ ids: string[] }>> {
  if (names.length === 0) return no("There is nobody to add yet.");
  if (names.length > MAX_AT_ONCE) return no(`Add ${MAX_AT_ONCE} students at a time at most.`);
  const mine = new Set(pass.classes.map((c) => c.id));
  const rows = names.map((n) => ({ name: tidyName(n.name), classId: n.classId, admissionNo: n.admissionNo.trim().slice(0, MAX_ADMISSION) || null }));
  for (const row of rows) {
    const problem = nameProblem(row.name);
    if (problem) return no(`“${row.name}”: ${problem}`);
    if (!mine.has(row.classId)) return no("One of the classes is no longer there. Open this page again.");
  }
  const already = await pass.repo.students({ left: true });
  if (already.length + rows.length > MAX_IN_SCHOOL) return no(`A school can have ${MAX_IN_SCHOOL.toLocaleString("en")} names at most. Write to us if you need more.`);
  const held = new Map(already.flatMap((s) => (s.admissionNo ? [[s.admissionNo.toLowerCase(), s] as const] : [])));
  for (const row of rows) {
    const holder = row.admissionNo ? held.get(row.admissionNo.toLowerCase()) : undefined;
    if (holder) return no(`${holder.name}${holder.leftAt ? ", who has left," : ""} already has admission number ${row.admissionNo}. Nobody was added.`);
  }
  // One statement, so the database itself makes it all or nobody.
  const made = await pass.repo.addStudents(rows);
  return made === "taken" ? no("Two students have the same admission number. Nobody was added.") : { ok: true, ids: made.map((s) => s.id) };
}

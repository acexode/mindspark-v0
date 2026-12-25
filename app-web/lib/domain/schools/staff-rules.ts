import type { InviteGrant, SchoolStatus, Staff } from "./types";

type Person = Pick<Staff, "id" | "admin" | "leftAt">;

/** Whether this person is the only administrator left. A school must always have one. */
export function isOnlyAdmin(staff: readonly Person[], id: string): boolean {
  const admins = staff.filter((s) => s.admin && !s.leftAt);
  return admins.length === 1 && admins[0]!.id === id;
}

export const ONLY_ADMIN = "The school must always have an administrator. Make someone else one first.";

/**
 * What an adult's account going would mean for one school of theirs. "blocked": they are its only administrator, and
 * others work or learn there, so they hand over first. "closes": there is nobody else, so the school closes with them.
 */
export function onDeparture(status: SchoolStatus, staff: readonly Person[], id: string, students: number): "leaves" | "blocked" | "closes" {
  if (!isOnlyAdmin(staff, id)) return "leaves";
  const others = staff.some((s) => s.id !== id && !s.leftAt);
  return status === "approved" && (others || students > 0) ? "blocked" : "closes";
}

type StaffGrant = Extract<InviteGrant, { kind: "staff" }>;

/** What an invitation gives, in words that follow "as": "an administrator", "class teacher of SS2 Gold, teaching it Mathematics". */
export function grantWords(grant: StaffGrant, names: { classes: ReadonlyMap<string, string>; subjects: ReadonlyMap<string, string> }): string {
  const parts: string[] = [];
  if (grant.admin) parts.push("an administrator");
  const own = grant.classTeacherOf && names.classes.get(grant.classTeacherOf);
  if (own) parts.push(`class teacher of ${own}`);
  const classesOf = new Map<string, string[]>();
  for (const t of grant.teaches ?? []) {
    const [subject, klass] = [names.subjects.get(t.subjectKey), names.classes.get(t.classId)];
    if (subject && klass) classesOf.set(subject, [...(classesOf.get(subject) ?? []), klass]);
  }
  const teaches = [...classesOf].map(([subject, at]) => `${subject} to ${listWords(at)}`);
  if (teaches.length > 0) parts.push(`teaching ${teaches.join("; ")}`);
  return parts.length > 0 ? listWords(parts) : "a teacher";
}

export function listWords(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

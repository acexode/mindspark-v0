import type { Guardian, InviteCode, LogEntry, School, SchoolClass, SchoolStudent, Staff, Teaching } from "@/lib/domain/schools/types";
import type * as t from "@/lib/server/db/school-schema";

/** Rows as the app reads them: Postgres writes times its own way, so each becomes an ISO string. */
const iso = (value: string) => new Date(value).toISOString();
const isoOr = (value: string | null) => (value === null ? null : iso(value));

export const toSchool = (r: typeof t.schools.$inferSelect): School => ({ ...r, decidedAt: isoOr(r.decidedAt), createdAt: iso(r.createdAt) }) as School;
export const toStaff = (r: typeof t.schoolStaff.$inferSelect): Staff => ({ ...r, joinedAt: iso(r.joinedAt), leftAt: isoOr(r.leftAt) });
export const toClass = (r: typeof t.schoolClasses.$inferSelect): SchoolClass => ({ ...r, createdAt: iso(r.createdAt) });
export const toTeaching = (r: typeof t.schoolTeaching.$inferSelect): Teaching => ({ ...r, createdAt: iso(r.createdAt) });
export const toStudent = (r: typeof t.schoolStudents.$inferSelect): SchoolStudent => ({ ...r, agreedAt: isoOr(r.agreedAt), leftAt: isoOr(r.leftAt), createdAt: iso(r.createdAt) });
export const toGuardian = (r: typeof t.guardians.$inferSelect): Guardian => ({ ...r, linkedAt: iso(r.linkedAt) }) as Guardian;
export const toLog = (r: typeof t.accessLog.$inferSelect): LogEntry => ({ ...r, at: iso(r.at), seenAt: isoOr(r.seenAt) }) as LogEntry;
/** Without the hash: nothing outside invites.ts has a use for it. */
export function toInvite(r: typeof t.inviteCodes.$inferSelect): InviteCode {
  const { id, kind, schoolId, childId, grant, createdBy } = r;
  return { id, kind, schoolId, childId, grant, createdBy, createdAt: iso(r.createdAt), expiresAt: iso(r.expiresAt), usedAt: isoOr(r.usedAt) } as InviteCode;
}

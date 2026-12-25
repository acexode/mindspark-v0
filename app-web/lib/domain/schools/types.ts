import type { ResultScheme, SchoolLetterhead } from "@/lib/domain/school-results/types";

/** Schools and parents, as the rest of the app sees them. Rows and their links are described in lib/server/db/school-schema.ts. */
export type SchoolStatus = "waiting" | "approved" | "refused" | "closed";

export interface SchoolSubject {
  /** Fixed for good once made, unique in the school. */
  key: string;
  name: string;
  /** The Mindspark subject with lessons for it, if there is one. Without it there are results but no tests. */
  subjectId?: string;
}

export interface SchoolCalendar {
  /** "2026/2027". */
  year: string;
  /** Position in the country's `terms`. */
  term: number;
  /** ISO dates (no time), in the school's own time zone. */
  startsOn: string;
  endsOn: string;
}

export interface School {
  id: string;
  name: string;
  country: string;
  region: string;
  town: string;
  phone: string;
  status: SchoolStatus;
  subjects: SchoolSubject[];
  calendar: SchoolCalendar | null;
  /** How results are marked. Empty until the school has set it (lib/domain/school-results). */
  schemes: ResultScheme[];
  logo: string | null;
  /** What else its report sheets say at the top. */
  letterhead: SchoolLetterhead;
  /** Set-up step -> "done" or "skipped". */
  setup: Record<string, "done" | "skipped">;
  decidedAt: string | null;
  decidedBy: string | null;
  createdAt: string;
}

export interface Staff {
  id: string;
  schoolId: string;
  profileId: string | null;
  name: string;
  admin: boolean;
  joinedAt: string;
  leftAt: string | null;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  level: string;
  arm: string;
  classTeacherId: string | null;
  createdAt: string;
}

export interface Teaching {
  id: string;
  schoolId: string;
  classId: string;
  subjectKey: string;
  staffId: string | null;
  roomId: string | null;
  createdAt: string;
}

export interface SchoolStudent {
  id: string;
  schoolId: string;
  classId: string | null;
  name: string;
  admissionNo: string | null;
  profileId: string | null;
  madeBySchool: boolean;
  agreedAt: string | null;
  leftAt: string | null;
  createdAt: string;
}

/** What using a code gives. */
export type InviteGrant =
  /** `teaches` and `classTeacherOf`: what they take over when they join, unless somebody else has been given it by then. */
  | { kind: "staff"; name: string; admin: boolean; teaches?: Array<{ classId: string; subjectKey: string }>; classTeacherOf?: string }
  /** Links a student who already has an account to their place on the class list. */
  | { kind: "student"; studentId: string }
  /** `childName` is what the parent is asked to confirm. */
  | { kind: "guardian"; childName: string };

export interface InviteCode {
  id: string;
  kind: InviteGrant["kind"];
  schoolId: string | null;
  childId: string | null;
  grant: InviteGrant;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
}

/** What a university student lets a parent see. Nothing until they choose. */
export interface Shares {
  studyDays: boolean;
  results: boolean;
  report: boolean;
}
export const NO_SHARES: Shares = { studyDays: false, results: false, report: false };

export interface Guardian {
  adultId: string;
  childId: string;
  via: "child" | "school" | "made";
  shares: Shares | null;
  consent: { at: string; noticeVersion: string } | null;
  linkedAt: string;
}
export const MAX_GUARDIANS = 4;

export type LogAction =
  | "password-reset"
  | "guardian-linked"
  | "guardian-removed"
  | "student-linked"
  | "student-moved"
  | "student-left"
  | "staff-invited"
  | "staff-joined"
  | "staff-changed"
  | "staff-left"
  | "class-handed-over"
  | "accounts-made"
  | "list-exported"
  | "school-signed-up"
  | "school-changed"
  | "school-decided"
  | "scheme-changed"
  | "results-handed-in"
  | "results-given-back"
  | "results-approved"
  | "results-published"
  | "result-corrected"
  | "register-changed"
  | "notice-sent"
  | "notice-withdrawn";

export interface LogEntry {
  id: string;
  schoolId: string | null;
  aboutId: string | null;
  actorId: string;
  actorName: string;
  action: LogAction;
  said: string;
  at: string;
  seenAt: string | null;
}

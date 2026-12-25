/**
 * A school's own term results (docs/schools-design.md §6.1). Marks are entered into a class's sheet for one term; when the
 * school publishes, each student's card is worked out once and kept as it was read, whatever changes later. Rows are in
 * lib/server/db/school-records-schema.ts.
 */

/** One column of marks: "1st test", out of 20. */
export interface ResultPart {
  key: string;
  name: string;
  max: number;
}

export interface GradeBand {
  grade: string;
  /** The lowest percentage that earns it. The bottom band starts at 0. */
  min: number;
  remark: string;
}

/** How a school marks some of its classes. The parts add up to 100. */
export interface ResultScheme {
  id: string;
  name: string;
  /** Class levels it is for. A level belongs to one scheme. */
  levels: string[];
  parts: ResultPart[];
  /** Highest first. */
  bands: GradeBand[];
  /** Place in class on the report sheet. Off until the school asks for it. */
  positions: boolean;
  /** Class average, highest and lowest beside each subject. */
  comparisons: boolean;
  /** What the class teacher rates: "Punctuality". Out of 5. `group` is a key in `ratingGroups`. */
  ratings: Array<{ key: string; name: string; group?: string }>;
  /** Headings the ratings are printed under: "Behaviour", "Skills". None: they are all under "Conduct". */
  ratingGroups?: Array<{ key: string; name: string }>;
  /** Earlier terms and the average so far from the second term on. Without it only the last term shows them. */
  earlierTerms?: boolean;
  /** One grade for the whole result, and how many of each grade were earned. */
  overall?: boolean;
}
export const RATING_MAX = 5;
/** What each number means, from 1. */
export const RATING_WORDS = ["Poor", "Fair", "Good", "Very good", "Excellent"] as const;

/** A mark, "absent" (counts as 0 and is shown as Abs), or null: not entered yet. */
export type Mark = number | "absent" | null;
export type Marks = Record<string, Mark>;

export type SheetStatus = "open" | "approved" | "published";

/** One class in one term. */
export interface ResultSheet {
  id: string;
  schoolId: string;
  classId: string;
  /** "2026/2027". */
  year: string;
  /** Position in the country's `terms`. */
  term: number;
  /** The class's scheme when the sheet was opened, kept with it. */
  scheme: ResultScheme;
  status: SheetStatus;
  /** Subject key -> who handed it in and when. A subject handed in is closed until it is given back. */
  handedIn: Record<string, { at: string; by: string }>;
  /** ISO date, printed on the card. */
  nextTermStarts: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
}

/** One student's marks in one subject. No row, or nothing but nulls: they don't take the subject. */
export interface ScoreRow {
  sheetId: string;
  subjectKey: string;
  studentId: string;
  marks: Marks;
  updatedAt: string;
}

/** What is written about a student on the sheet, before it is published. */
export interface CardNotes {
  /** Rating key -> 1 to 5. */
  ratings?: Record<string, number>;
  teacherComment?: string;
  headComment?: string;
}

export interface CardRow {
  sheetId: string;
  studentId: string;
  notes: CardNotes;
  /** What the student and parent read. Null until published. */
  card: ReportCard | null;
}

export interface CardSubject {
  key: string;
  name: string;
  /** The Mindspark subject, when there are lessons for it. */
  subjectId?: string;
  marks: Marks;
  /** Out of 100, rounded as printed. */
  total: number;
  grade: string;
  remark: string;
  position?: number;
  classAverage?: number;
  highest?: number;
  lowest?: number;
  /** In the last term, or from the second if the school asks: each term's total in order (null where there was none) and their average. */
  terms?: Array<number | null>;
  yearAverage?: number;
}

/** A finished report card: everything on it, in the words and names of that day. Never worked out again. */
export interface ReportCard {
  v: 1;
  school: { name: string; town: string; region: string } & SchoolLetterhead;
  /** The student's name on the class list then. */
  student: { name: string; admissionNo: string | null };
  className: string;
  level: string;
  year: string;
  term: number;
  termName: string;
  parts: ResultPart[];
  bands: GradeBand[];
  subjects: CardSubject[];
  /** Marks won and marks possible, over the subjects taken. */
  total: number;
  outOf: number;
  /** Mean of the subject totals, to one decimal place. */
  average: number;
  classSize: number;
  position?: number;
  classAverage?: number;
  /** The best and the lowest average in the class. */
  classHighest?: number;
  classLowest?: number;
  yearAverage?: number;
  /** The year isn't over: `yearAverage` is over the terms so far. */
  yearSoFar?: true;
  overall?: { grade: string; remark: string };
  ratings: Array<{ name: string; value: number; group?: string }>;
  attendance: AttendanceTotals | null;
  teacherComment: { text: string; by: string } | null;
  headComment: { text: string; by: string } | null;
  nextTermStarts: string | null;
  /** ISO date this term ended, when the school's calendar was still on it. */
  termEnded?: string;
  publishedAt: string;
  /** Every change after it was published, oldest first: "Physics, 2nd test: 12 changed to 21". */
  corrections: Array<{ at: string; said: string }>;
}

/** What a school adds under its name on report sheets, each only if it wants it. */
export interface SchoolLetterhead {
  motto?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface AttendanceTotals {
  /** Days a register was taken for their class. */
  opened: number;
  /** Late counts as present. */
  present: number;
  late: number;
  absent: number;
}

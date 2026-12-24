import type { Calibration } from "@/lib/domain/confidence/calibration";
import type { MasteryState } from "@/lib/domain/mastery/mastery";
import type { StartingPoint } from "./starting-points";
import type { PatternsReport } from "./patterns";
import type { TeachBackReport } from "./teach-back";

/** Who the page is written for. The numbers are identical; only the wording and a few labels change. */
export type Audience = "student" | "parent";

export interface SchoolBranding {
  name: string;
  /** A small image as a data URL (png, jpeg or webp). Absent when the school has not set one. */
  logo?: string;
}

export interface ReportSubject {
  id: string;
  name: string;
  accent: string;
  mastery: number;
  state: MasteryState;
  answered: number;
  practised: number;
  total: number;
}

export interface FocusTopic {
  subjectName: string;
  topicName: string;
  mastery: number;
}

export interface ReportActivity {
  /** Days in the last 30 with at least one answer or lesson. */
  activeDays: number;
  answered: number;
  /** Percent right over the last 30 days, or null when nothing was answered. */
  accuracy: number | null;
  /** Questions answered in each of the last four weeks, oldest first. */
  weeks: Array<{ label: string; answered: number }>;
}

export interface UtmeReport {
  enough: boolean;
  evidence: number;
  low: number;
  mid: number;
  high: number;
  outOf: number;
  daysToExam: number;
  subjects: Array<{ name: string; low: number; mid: number; high: number }>;
}

export interface SsceReport {
  subjects: Array<{ name: string; percent: number; grade: string; credit: boolean; answered: number; enough: boolean }>;
}

export interface ReportData {
  studentName: string;
  classLabel: string;
  /** "Secondary school", "University", with the programme or institution when known. */
  levelLabel: string;
  undergraduate: boolean;
  today: string;
  subjects: ReportSubject[];
  /** Mean mastery over every subject, started or not. */
  overall: number;
  startedCount: number;
  answeredTotal: number;
  /** Null, like `activity` and `studyHours`, on the report of a university student who doesn't share their study days. */
  streak: number | null;
  /** Undergraduates only: hours of study logged. */
  studyHours: number | null;
  activity: ReportActivity | null;
  focus: FocusTopic[];
  mistakesOpen: number;
  utme: UtmeReport | null;
  ssce: SsceReport | null;
  /** How often the student is right when they say they are very sure (and so on). Absent below 30 rated answers. */
  calibration?: Calibration | null;
  /** When progress was brought from another device (a `.mindspark` file), the latest such day, ISO. Shown in the footer. */
  importedAt?: string | null;
  /** Lessons explained in Teach Me Back and badges earned. Absent or null when none were. */
  teachBack?: TeachBackReport | null;
  /** Confirmed mistake patterns by name and how many are put right (plan 3.2). Absent or null when there are none. */
  patterns?: PatternsReport | null;
  /** One line from the GPA or term results page (entered by the student), or null when nothing is entered. */
  schoolResults?: string | null;
  /** Where the placement check started a JSS2 or JSS3 student, per subject. Absent or empty when they never took it. */
  startingPoints?: StartingPoint[];
  /** One line on viva or interview practice, added by the page; missing when there has been none. */
  vivas?: string | null;
}

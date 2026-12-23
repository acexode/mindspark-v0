import type { EducationLevel } from "@/lib/domain/student/types";

/**
 * Classes: a teacher, a class students join by code, and timed tests the class sits. Kept apart from the student's
 * profile: a class belongs to the teacher, and what a student does in it is visible only as described on the join page.
 *
 * Room is left for a school account (a class would gain a `schoolId`) and for parents; neither exists yet.
 */
export interface Teacher {
  /** The account's profile id. A teacher has no student profile under it. */
  id: string;
  /** What students see, e.g. "Mrs Adeyemi". */
  name: string;
  school?: string;
  /** The privacy notice they agreed to. */
  consent: { at: string; noticeVersion: string };
  createdAt: string;
}

export interface ClassRoom {
  id: string;
  teacherId: string;
  /** Six characters from code.ts. Renewing it stops the old one working. */
  code: string;
  /** False once the teacher closes joining. Students already in stay in. */
  joining: boolean;
  name: string;
  level: EducationLevel;
  /** JSS1–SS3 or Year1–Year6: decides which questions suit the class. */
  classLevel: string;
  subjectIds: string[];
  createdAt: string;
}

export interface ClassMember {
  /** How the teacher's screen names this student. Never the profile id, which must not reach another browser. */
  id: string;
  classId: string;
  profileId: string;
  /** The name the student chose to join with. The only thing about them a teacher sees besides test results. */
  name: string;
  /** Also when they agreed to what the join page says a teacher sees. */
  joinedAt: string;
}

/** Time added to a test after it was set (extra-time.ts). */
export interface ExtraTime {
  /** How many times time has been added. A screen says how many it had seen, so two tabs can't add twice by accident. */
  times: number;
  /** Added for everyone, in all. */
  minutes: number;
  /** Profile id -> time given to that student alone: how much in all, and when the test closes for them. */
  people: Record<string, { minutes: number; until: string }>;
  /** Set when someone's own time runs past closing and the answers were not out yet: the whole class's results wait. */
  resultsHeldUntil?: string;
}

export interface ClassTest {
  id: string;
  classId: string;
  title: string;
  subjectId: string;
  /** What the teacher chose to test. */
  subtopicIds: string[];
  /** Changed only while a draft; the same for every student. */
  questionIds: string[];
  /** Questions the teacher swapped out, so a swap never brings one back. */
  replaced: string[];
  /** A draft is seen only by the teacher. "set" with a future `opensAt` is waiting to open. */
  status: "draft" | "set";
  minutes: number;
  opensAt: string;
  closesAt: string;
  extra?: ExtraTime;
  createdAt: string;
}

/** One question as one student meets it: the options are real option ids in the order shown. */
export interface PaperItem {
  questionId: string;
  options: string[];
}

export interface TestAttempt {
  testId: string;
  classId: string;
  profileId: string;
  /** Fixed when the student starts, so a reload shows the same order. */
  paper: PaperItem[];
  startedAt: string;
  deadline: string;
  /** Question id -> real option id. */
  answers: Record<string, string>;
  flagged: string[];
  /** When it was handed in, or when time ran out if it never was. */
  submittedAt?: string;
  /** Who ended it. A student who handed it in themselves is never let back in. Missing on attempts from before extra time. */
  endedBy?: "student" | "time";
  /** Question id -> right. Worked out on the server; sent to nobody before the test closes. */
  marks?: Record<string, boolean>;
  /** Set once the answers have gone into the student's own practice record, so they count once. */
  countedAt?: string;
  /** Questions counted before a teacher reopened this attempt; they are never counted again. */
  counted?: string[];
  /** Minutes the teacher has added to this attempt, in all. */
  extraMinutes?: number;
  /** A reopened attempt: when it carried on, and how long was spent before that. */
  resumedAt?: string;
  satMs?: number;
}

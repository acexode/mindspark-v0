import type { AcademicsState, TermResultsState } from "@/lib/domain/academic-planning/types";
import type { ArenaState } from "@/lib/domain/arena/types";
import type { StoredMemory } from "@/lib/domain/learning-memory/types";
import type { ConsentRecord } from "@/lib/domain/privacy/consent";
import type { LabState } from "@/lib/domain/labs/types";
import type { ChallengeState } from "@/lib/domain/challenges/types";
import type { ConstructionState } from "@/lib/domain/board/constructions";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import type { MisconceptionMap } from "@/lib/domain/misconceptions/types";
import type { MistakeNotebook } from "@/lib/domain/mistakes/notebook";
import type { PlacementState } from "@/lib/domain/placement/types";
import type { OfflineRecord } from "@/lib/domain/offline/types";
import type { PlannerState } from "@/lib/domain/planner/types";
import type { SchoolBranding } from "@/lib/domain/report/types";
import type { IgcseState } from "@/lib/domain/igcse/types";
import type { SsceState } from "@/lib/domain/ssce/types";
import type { TeachBackState } from "@/lib/domain/teach-back/types";
import type { UtmeState } from "@/lib/domain/utme/types";
import type { ActivityLog } from "./activity";

export type EducationLevel = "secondary" | "undergraduate";
export type ExamTarget = "WAEC" | "NECO" | "JAMB" | "IGCSE" | "none";
export type AgeBand = "12-13" | "14-16" | "17-20" | "21+";
export type LearningGoal = "foundations" | "school" | "exam" | "research";

export interface AccessibilityPreferences {
  dyslexiaFriendlyFont: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  textScale: number;
  /** Shows the Listen button on lessons. On unless the student turns it off. */
  readAloud: boolean;
}

/** How the app teaches, as opposed to how it looks (that is `AccessibilityPreferences`). */
export interface LearningPreferences {
  /** "Ask how sure I am": confidence chips on some questions. On unless the student turns it off. */
  askConfidence?: boolean;
}

/** Absent preferences, or a setting saved before it existed, read as the default. */
export function asksConfidence(profile: Pick<StudentProfile, "preferences">): boolean {
  return profile.preferences?.askConfidence ?? true;
}

export interface StudentProfile {
  preferredName: string;
  ageBand: AgeBand;
  educationLevel: EducationLevel;
  /** JSS1–SS3 or IGCSE1–IGCSE2 for secondary, Year1–Year4 for undergraduate. */
  classLevel: string;
  institution?: string;
  programme?: string;
  /** Undergraduate only — the programme slug they are enrolled on, e.g. "bsc-computer-science". */
  programmeId?: string;
  /** Undergraduate only — the semester they are currently in. */
  currentSemester?: 1 | 2;
  examTargets: ExamTarget[];
  /** Subject IDs the student chose at onboarding, e.g. "sec.mathematics". */
  selectedSubjectIds: string[];
  goal: LearningGoal;
  onboarded: boolean;
  xp: number;
  streak: number;
  lastActiveDate: string | null;
  /** Mastery keyed by subtopic ID. Topic and subject mastery are derived. */
  mastery: MasteryMap;
  /** Last visited subtopic per subject, for "Continue where you left off". */
  lastVisited: Record<string, string>;
  /** Best topic-practice accuracy (0–100), keyed by topic ID. Unlocks the next topic at 50%. */
  topicPracticeBest: Record<string, number>;
  /**
   * Question IDs already answered, keyed by subtopic ID. Practice draws from
   * unanswered questions first so a large bank is worked through rather than
   * resampled forever, and so coverage can be reported honestly.
   */
  answeredQuestionIds: Record<string, string[]>;
  /**
   * Subtopics the student has actually opened a lesson for, as ISO timestamps.
   * Topic-level practice is scoped to these — a student should not be asked
   * about a subtopic they have not reached yet.
   */
  visitedSubtopicIds: Record<string, string>;
  /** Accumulated study minutes per course (subject id). Undergraduate only. */
  studyMinutes: Record<string, number>;
  /** ISO timestamp of last activity per course (subject id). Undergraduate only. */
  lastStudiedAt: Record<string, string>;
  /** Questions answered and lessons opened per day, for the weekly chart and the dashboard. */
  activity: ActivityLog;
  accessibilityPreferences: AccessibilityPreferences;
  /** Learning settings. Absent until the student changes one; read through helpers such as `asksConfidence`. */
  preferences?: LearningPreferences;
  /** SS2/SS3 with an account only. Absent until the student sets up UTME prep. */
  utme?: UtmeState;
  /** Questions answered wrong anywhere, re-asked until right twice on separate days. Absent until the first miss. */
  mistakes?: MistakeNotebook;
  /** Study planner settings and marked sessions, and today's sessions as first shown. Absent until the student sets it up; the rest of the plan is derived. */
  planner?: PlannerState;
  /** SS2/SS3 with an account only. Created the first time the student practises for WAEC/NECO. */
  ssce?: SsceState;
  /** Cambridge IGCSE written papers and questions (/igcse). */
  igcse?: IgcseState;
  /** Name and logo printed on the progress report. Set by the student or a parent; absent until then. */
  school?: SchoolBranding;
  /** Teach Me Back per subtopic: best coverage, badge date, last attempt. Absent until the first one. */
  teachBack?: TeachBackState;
  /** Progress brought from another device (a `.mindspark` file), oldest first. Shown on Profile and the report. */
  imports?: ImportRecord[];
  /** Learning memory the student set or removed: their goals, preferences and hidden facts. The rest is derived. */
  memory?: StoredMemory;
  /**
   * Agreement to the privacy notice (and, for secondary students, that a parent or guardian knows). Accounts only;
   * a guest is never asked. Not carried in a downloaded file: the account that imports keeps its own.
   */
  consent?: ConsentRecord;
  /** Undergraduate results per semester, the grading scale and a CGPA target. Absent until the first entry. */
  academics?: AcademicsState;
  /** Secondary school term scores and WAEC/NECO grade targets. Absent until the first entry. */
  termResults?: TermResultsState;
  /**
   * Misconception detection (plan 3.2): one entry per misconception the student has chosen an answer from, with its
   * status (suspected, confirmed, resolved…), recent hits and follow-up dates. Written only by
   * lib/server/misconceptions; read through `readMisconceptionMap`, which drops entries that do not parse.
   */
  misconceptions?: MisconceptionMap;
  /** Virtual lab: experiments in progress (their seeds) and finished attempts. Absent until the first experiment. */
  labs?: LabState;
  /** Real-world challenges: stages in progress and finished runs with their XP. Absent until the first challenge. */
  challenges?: ChallengeState;
  /** Arena (plan 6.2): ratings per subject, personal bests per topic, weekly cards and recent matches. Read through `readArena`. */
  arena?: ArenaState;
  /** Ruler-and-compasses tasks on the board: steps looked at and when each was finished. Absent until the first one. */
  constructions?: ConstructionState;
  /**
   * The JSS2/JSS3 placement check per subject: one in progress, where it started the student, or that they chose to start
   * from the beginning. A starting point only: it never touches mastery, XP or completion (lib/domain/placement).
   */
  placement?: PlacementState;
  /** What each device that studied offline has sent so far (lib/server/offline). Never exported, so never imported. */
  offline?: OfflineRecord;
}

/** One import: when it happened, when the file was made, and how many answers it brought. */
export interface ImportRecord {
  at: string;
  exportedAt: string;
  appVersion: string;
  answers: number;
}

export const DEFAULT_ACCESSIBILITY: AccessibilityPreferences = {
  dyslexiaFriendlyFont: false,
  reducedMotion: false,
  highContrast: false,
  textScale: 1,
  readAloud: true,
};

export const DEFAULT_STUDENT_PROFILE: StudentProfile = {
  preferredName: "",
  ageBand: "14-16",
  educationLevel: "secondary",
  classLevel: "SS2",
  examTargets: [],
  selectedSubjectIds: [],
  goal: "school",
  onboarded: false,
  xp: 0,
  streak: 1,
  lastActiveDate: null,
  mastery: {},
  lastVisited: {},
  topicPracticeBest: {},
  answeredQuestionIds: {},
  visitedSubtopicIds: {},
  studyMinutes: {},
  lastStudiedAt: {},
  activity: {},
  accessibilityPreferences: DEFAULT_ACCESSIBILITY,
};

export const SECONDARY_CLASS_LEVELS = ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3", "IGCSE1", "IGCSE2"] as const;
export const UNDERGRADUATE_CLASS_LEVELS = ["Year1", "Year2", "Year3", "Year4", "Year5", "Year6"] as const;

/** A level's classes, youngest first. */
export function classesFor(level: "secondary" | "undergraduate"): readonly string[] {
  return level === "undergraduate" ? UNDERGRADUATE_CLASS_LEVELS : SECONDARY_CLASS_LEVELS;
}

import type { EducationLevel } from "@/lib/domain/student/types";
import { usdToMicros } from "./prices";

/**
 * Daily limits on what the operator's online model may spend on one student, and on everyone together.
 * Pure: the caller reads today's usage and passes it in.
 *
 * Every model call names a feature; features share an allowance ("bucket"), so a student who has used today's
 * tutor time can still have a theory answer pre-marked, and a long study guide does not eat the tutor.
 */
export const AI_FEATURES = [
  "tutor",
  "tutor-scope",
  "tutor-suggestions",
  "teachback-mark",
  "selection-notes",
  "theory-marking",
  "coach-summary",
  "study-lab",
  "topic-guide",
  "material-chat",
  "drafting",
  "workspace-hint",
  "lab-marking",
  "challenge-explain",
  "viva",
  "homework-extract",
  "homework-map",
  "homework-solve",
  "homework-help",
  "board-notes",
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/** chat: the tutor and lesson help. exam: optional help on WAEC/NECO and mock reviews. study: Study lab, drafting and the viva panel (heavy). */
export type AiBucket = "chat" | "exam" | "study";

export const FEATURE_BUCKET: Readonly<Record<AiFeature, AiBucket>> = {
  tutor: "chat",
  "tutor-scope": "chat",
  "tutor-suggestions": "chat",
  "teachback-mark": "chat",
  "selection-notes": "chat",
  "theory-marking": "exam",
  "coach-summary": "exam",
  "study-lab": "study",
  "topic-guide": "study",
  "material-chat": "study",
  drafting: "study",
  "workspace-hint": "chat",
  "lab-marking": "exam",
  "challenge-explain": "chat",
  viva: "study",
  // Homework: reading the sheet and placing it in the curriculum are study work; the help itself is tutor time.
  "homework-extract": "study",
  "homework-map": "study",
  "homework-solve": "chat",
  "homework-help": "chat",
  // Notes on a drawing send a picture, which costs like reading a photo of homework.
  "board-notes": "study",
};

/** A task name used in logs ("teachback-mark") may be a feature; anything else counts as tutor time. */
export function asFeature(name: string): AiFeature {
  return (AI_FEATURES as readonly string[]).includes(name) ? (name as AiFeature) : "tutor";
}

export interface AiLimits {
  /** Per student per Lagos day, in millionths of a dollar. */
  student: Readonly<Record<EducationLevel, Readonly<Record<AiBucket, number>>>>;
  /** Everyone together per Lagos day; 0 turns the ceiling off. */
  globalDaily: number;
  /** Share of the global ceiling at which the operator is warned in the log. */
  alertAt: number;
}

/**
 * Defaults, in dollars. Measured 21 December 2026 through the app: a tutor turn (gpt-4o reply, gpt-4o-mini follow-up
 * chips and scope check) costs about $0.006, so the chat allowance is about 20 turns a day for secondary and 25 for
 * university. Exam and study features run on
 * gpt-5.6-luna: from $0.0002 (a coach summary) to $0.005 (a study guide). See docs/hosting-checklist.md §8 for the arithmetic.
 */
export const DEFAULT_LIMITS_USD = {
  secondary: { chat: 0.12, exam: 0.01, study: 0.02 },
  undergraduate: { chat: 0.15, exam: 0.01, study: 0.06 },
  globalDaily: 100,
  alertAt: 0.8,
} as const;

/** Every setting, its environment variable and its default, so the docs and the code cannot disagree. */
export const LIMIT_ENV: ReadonlyArray<{ env: string; level?: EducationLevel; bucket?: AiBucket; usd: number }> = [
  { env: "AI_LIMIT_SECONDARY_CHAT_USD", level: "secondary", bucket: "chat", usd: DEFAULT_LIMITS_USD.secondary.chat },
  { env: "AI_LIMIT_SECONDARY_EXAM_USD", level: "secondary", bucket: "exam", usd: DEFAULT_LIMITS_USD.secondary.exam },
  { env: "AI_LIMIT_SECONDARY_STUDY_USD", level: "secondary", bucket: "study", usd: DEFAULT_LIMITS_USD.secondary.study },
  { env: "AI_LIMIT_UNIVERSITY_CHAT_USD", level: "undergraduate", bucket: "chat", usd: DEFAULT_LIMITS_USD.undergraduate.chat },
  { env: "AI_LIMIT_UNIVERSITY_EXAM_USD", level: "undergraduate", bucket: "exam", usd: DEFAULT_LIMITS_USD.undergraduate.exam },
  { env: "AI_LIMIT_UNIVERSITY_STUDY_USD", level: "undergraduate", bucket: "study", usd: DEFAULT_LIMITS_USD.undergraduate.study },
  { env: "AI_GLOBAL_DAILY_USD", usd: DEFAULT_LIMITS_USD.globalDaily },
];

/** A dollar amount from the environment; blank or not a number keeps the default, a negative counts as 0. */
function usdFrom(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return usdToMicros(fallback);
  const n = Number(raw);
  return Number.isFinite(n) ? usdToMicros(Math.max(0, n)) : usdToMicros(fallback);
}

export function readLimits(env: Record<string, string | undefined> = {}): AiLimits {
  const student = {
    secondary: { chat: 0, exam: 0, study: 0 },
    undergraduate: { chat: 0, exam: 0, study: 0 },
  };
  let globalDaily = 0;
  for (const row of LIMIT_ENV) {
    const value = usdFrom(env[row.env], row.usd);
    if (row.level && row.bucket) student[row.level][row.bucket] = value;
    else globalDaily = value;
  }
  return { student, globalDaily, alertAt: DEFAULT_LIMITS_USD.alertAt };
}

/** "student": this student's allowance for the feature is used up. "global": the whole app's ceiling is reached. */
export type LimitKind = "student" | "global";

export interface UsageNow {
  /** This student's spend today per feature, in micros. */
  byFeature: Partial<Record<AiFeature, number>>;
  /** Everyone's spend today, in micros. */
  globalToday: number;
}

export type BudgetDecision = { allowed: true } | { allowed: false; kind: LimitKind; bucket: AiBucket };

export function bucketSpend(byFeature: UsageNow["byFeature"], bucket: AiBucket): number {
  return AI_FEATURES.filter((f) => FEATURE_BUCKET[f] === bucket).reduce((sum, f) => sum + (byFeature[f] ?? 0), 0);
}

/**
 * Whether one more call on the operator's key is allowed. Limits are checked before a call, so the last call of the
 * day may go a little over (one tutor reply, or one Study lab run); that is the price of never cutting a reply off.
 */
export function decideBudget(feature: AiFeature, level: EducationLevel, usage: UsageNow, limits: AiLimits): BudgetDecision {
  const bucket = FEATURE_BUCKET[feature];
  if (limits.globalDaily > 0 && usage.globalToday >= limits.globalDaily) return { allowed: false, kind: "global", bucket };
  if (bucketSpend(usage.byFeature, bucket) >= limits.student[level][bucket]) return { allowed: false, kind: "student", bucket };
  return { allowed: true };
}

/** "alert" once spend crosses the warning share, "cap" once it reaches the ceiling. */
export function globalAlertLevel(globalToday: number, limits: AiLimits): "none" | "alert" | "cap" {
  if (limits.globalDaily <= 0) return "none";
  if (globalToday >= limits.globalDaily) return "cap";
  return globalToday >= limits.globalDaily * limits.alertAt ? "alert" : "none";
}

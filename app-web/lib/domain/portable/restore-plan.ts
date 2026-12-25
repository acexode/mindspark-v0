import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { ExportManifest } from "./format";
import type { ExportPayload, ExportedSession, SessionStoreName } from "./payload";
import { normaliseSchool } from "@/lib/domain/report/branding";
import { asStudentProfile } from "./profile-schema";

/**
 * What an import would bring in (the preview the student confirms), whether the account may take it, and the exact
 * writes it becomes. All pure: the server only reads the account's current state and carries out the plan.
 */
export interface ImportPreview {
  name: string;
  educationLevel: StudentProfile["educationLevel"];
  classLevel: string;
  subjectIds: string[];
  answers: number;
  lessons: number;
  materials: number;
  exams: number;
  /** yyyy-mm-dd of the first and last day with any activity, or null for a file with none. */
  firstDay: string | null;
  lastDay: string | null;
  exportedAt: string;
  appVersion: string;
}

/** The preview as the browser gets it: subject names resolved, and whether this account can take the file. */
export interface PreviewView extends ImportPreview {
  subjects: string[];
  encrypted: boolean;
  /** The signed-in account already has progress, so this file cannot come in. */
  blocked: boolean;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Answers in the evidence log (summaries count theirs); profiles from before the log fall back to the daily counts. */
export function answerCount(payload: Pick<ExportPayload, "evidence" | "profile">): number {
  const fromLog = sum(payload.evidence.map((e) => (e.k === "answer" ? 1 : e.k === "summary" ? e.answers : 0)));
  return fromLog > 0 ? fromLog : sum(Object.values(payload.profile.activity).map((d) => d.answered));
}

function lessonCount(payload: ExportPayload): number {
  const fromLog = sum(payload.evidence.map((e) => (e.k === "lesson" ? 1 : e.k === "summary" ? e.lessons : 0)));
  return Math.max(fromLog, Object.keys(payload.profile.visitedSubtopicIds).length);
}

function activeDays(payload: ExportPayload): string[] {
  const days = new Set(Object.keys(payload.profile.activity).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  for (const event of payload.evidence) {
    days.add((event.k === "summary" ? event.from : event.at).slice(0, 10));
    if (event.k === "summary") days.add(event.at.slice(0, 10));
  }
  return [...days].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
}

export function previewOf(payload: ExportPayload, manifest: Pick<ExportManifest, "createdAt" | "appVersion">): ImportPreview {
  const days = activeDays(payload);
  return {
    name: payload.profile.preferredName,
    educationLevel: payload.profile.educationLevel,
    classLevel: payload.profile.classLevel,
    subjectIds: payload.profile.selectedSubjectIds,
    answers: answerCount(payload),
    lessons: lessonCount(payload),
    materials: payload.materials.length,
    exams: payload.sessions["utme-mocks"].filter((s) => s.submittedAt).length + payload.sessions["ssce-mocks"].filter((s) => s.submittedAt).length + payload.sessions["igcse-papers"].filter((s) => s.submittedAt).length,
    firstDay: days[0] ?? null,
    lastDay: days.at(-1) ?? null,
    exportedAt: manifest.createdAt,
    appVersion: manifest.appVersion,
  };
}

/** What the signed-in account already holds, as far as an import is concerned. */
export interface AccountHoldings {
  profile: StudentProfile | null;
  /** Answer, lesson, teach-back and exam events (an account made today has none). */
  learningEvents: number;
  materials: number;
  sessions: number;
}

/**
 * True when the account already has learning progress, so an import is refused. Settings chosen at sign-up and
 * onboarding (name, class, subjects, reading settings) are not progress: the file's replace them.
 */
export function hasProgress({ profile, learningEvents, materials, sessions }: AccountHoldings): boolean {
  if (learningEvents > 0 || materials > 0 || sessions > 0) return true;
  if (!profile) return false;
  return (
    profile.xp > 0 ||
    Object.keys(profile.mastery ?? {}).length > 0 ||
    Object.keys(profile.answeredQuestionIds ?? {}).length > 0 ||
    Object.keys(profile.visitedSubtopicIds ?? {}).length > 0 ||
    Boolean(profile.utme || profile.ssce || profile.igcse || profile.teachBack || profile.mistakes || profile.planner || profile.academics || profile.termResults || Object.keys(profile.misconceptions ?? {}).length > 0) ||
    (profile.imports?.length ?? 0) > 0
  );
}

export const LEARNING_KINDS = ["answer", "lesson", "teachback", "worked-example", "exam", "summary", "import"] as const satisfies readonly EvidenceEvent["k"][];

export interface RestorePlan {
  profile: StudentProfile;
  events: EvidenceEvent[];
  materials: ExportPayload["materials"];
  /** Oldest first, so saving them in order leaves the newest as the newest. */
  sessions: Record<SessionStoreName, ExportedSession[]>;
  // Version 4 (viva sessions).
  viva?: ExportPayload["viva"];
  // Version 5 (drawing boards).
  boards?: ExportPayload["boards"];
}

/** Unsubmitted exam sessions are left behind: their clock ran on the other device, and a deadline is the server's. */
function keptSessions(sessions: ExportedSession[], examStore: boolean): ExportedSession[] {
  return [...sessions].filter((s) => !examStore || s.submittedAt).reverse();
}

export function planRestore(payload: ExportPayload, manifest: Pick<ExportManifest, "createdAt" | "appVersion">, now: Date): RestorePlan {
  const at = now.toISOString();
  const answers = answerCount(payload);
  const imported = asStudentProfile(payload.profile);
  // The logo is shown as an image on the report: only a small png, jpeg or webp passes, as when a student saves one.
  const school = imported.school ? normaliseSchool(imported.school) : null;
  const profile: StudentProfile = {
    ...imported,
    school: school ?? undefined,
    // A file can be changed by hand, so a school's card in one is shown to the student only, and marked.
    termResults: imported.termResults?.fromSchool
      ? { ...imported.termResults, fromSchool: imported.termResults.fromSchool.map((kept) => ({ ...kept, broughtIn: true as const })) }
      : imported.termResults,
    imports: [...(imported.imports ?? []), { at, exportedAt: manifest.createdAt, appVersion: manifest.appVersion, answers }],
  };
  const events: EvidenceEvent[] = [...payload.evidence, { k: "import", at, from: manifest.createdAt, events: payload.evidence.length, answers }];
  return {
    profile,
    events,
    materials: payload.materials,
    sessions: {
      "utme-mocks": keptSessions(payload.sessions["utme-mocks"], true),
      "ssce-mocks": keptSessions(payload.sessions["ssce-mocks"], true),
      "teach-back": keptSessions(payload.sessions["teach-back"], false),
      homework: keptSessions(payload.sessions.homework, false),
      "igcse-papers": keptSessions(payload.sessions["igcse-papers"], true),
    },
    // Version 4 (viva sessions): kept whatever their state; a session simply carries on here.
    viva: payload.viva ?? [],
    boards: payload.boards ?? [],
  };
}

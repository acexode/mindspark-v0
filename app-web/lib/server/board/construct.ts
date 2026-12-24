import "server-only";
import type { Construction } from "@/lib/content/construction-schema";
import { TOOL_FOR } from "@/lib/content/construction-validate";
import { subtopicForClass } from "@/lib/content/constructions";
import { checkConstruction, type CheckResult } from "@/lib/domain/board/geometry/check";
import type { GeoObject } from "@/lib/domain/board/geometry/types";
import { readConstructions, withFinish, withTrueStart } from "@/lib/domain/board/constructions";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { applyCourseEvidence } from "@/lib/server/exams/record";

/** A construction is a full exam part: it counts as a difficulty-2 answer. */
const DIFFICULTY = 2;

/** Judges a drawing sent by the browser: the task's own start put back, forbidden tools left out. */
export function judge(task: Construction, sent: readonly GeoObject[]): CheckResult {
  const objects = withTrueStart(task.start, sent);
  const forbidden = objects.some((o) => !o.given && TOOL_FOR[o.k] && !task.tools.includes(TOOL_FOR[o.k]!));
  if (forbidden) return { status: "empty", targets: task.goal.map((t) => ({ what: t.what, state: "missing" })), moves: [], tried: 0 };
  return checkConstruction(objects, task.goal);
}

export interface Finish {
  /** True the one time it adds to mastery. */
  counted: boolean;
  /** Every step was showing, so it is practice; doing it again without them counts. */
  guided: boolean;
}

/** Records a passed task, on the lesson the student's own class has been taught. Mastery moves once, through the same path a lab's result takes. */
export function applyFinish(profile: StudentProfile, task: Construction, today: string, into: EvidenceEvent[]): { profile: StudentProfile; finish: Finish } {
  const { state, counts, guided } = withFinish(readConstructions(profile.constructions), task.id, task.steps.length, today);
  const next = counts ? applyCourseEvidence(profile, { id: task.id, subtopicId: subtopicForClass(task, profile.classLevel), difficulty: DIFFICULTY }, true, today, { src: "construction", into }) : profile;
  return { profile: { ...next, constructions: state }, finish: { counted: counts, guided } };
}

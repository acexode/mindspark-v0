"use server";

import { getConstruction } from "@/lib/content/constructions";
import type { CheckResult } from "@/lib/domain/board/geometry/check";
import { geometrySchema } from "@/lib/domain/board/geometry/schema";
import type { GeoObject } from "@/lib/domain/board/geometry/types";
import { readConstructions, stepObjects, withFreshStart, withStepSeen } from "@/lib/domain/board/constructions";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { applyFinish, judge, type Finish } from "@/lib/server/board/construct";
import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId, readProfile, updateProfile } from "@/lib/server/profile/store";
import { todayIso } from "@/lib/server/utme/service";

export interface Step {
  text: string;
  /** What this step adds, to draw faintly on the board. */
  objects: GeoObject[];
}
type Failed = { ok: false; message: string };
const GONE: Failed = { ok: false, message: "That construction is not available." };

/** One step, in words and as a faint drawing. Looking is remembered until the student starts again. */
export async function showStep(taskId: string, step: number): Promise<{ ok: true; step: Step } | Failed> {
  const task = getConstruction(taskId);
  const asked = task?.steps[step - 1];
  if (!task || !asked || !(await readProfile())) return GONE;
  await updateProfile((p) => ({ ...p, constructions: withStepSeen(readConstructions(p.constructions), taskId, step) }));
  return { ok: true, step: { text: asked.text, objects: stepObjects(task.solution, task.start, asked.adds) } };
}

export async function startAgain(taskId: string): Promise<void> {
  if (!getConstruction(taskId) || !(await readProfile())) return;
  await updateProfile((p) => ({ ...p, constructions: withFreshStart(readConstructions(p.constructions), taskId) }));
}

export type Checked = { ok: true; result: CheckResult; finish?: Finish & { why: string } } | Failed;

/**
 * Checks the drawing on the server and, when it holds, records it. Why it works is told only then. While the student is
 * still writing a theory answer about this task (`answering`), the check says what is there and what is not, nothing more.
 */
export async function checkDrawing(taskId: string, sent: unknown, answering = false): Promise<Checked> {
  const task = getConstruction(taskId);
  if (!task || !(await readProfile())) return GONE;
  const objects = geometrySchema.safeParse(sent);
  if (!objects.success) return { ok: false, message: "That drawing could not be read. Try again." };
  const judged = judge(task, objects.data);
  const result = answering ? { ...judged, targets: judged.targets.map((t) => ({ ...t, say: undefined })) } : judged;
  if (result.status !== "done") return { ok: true, result };
  const trail: EvidenceEvent[] = [];
  let finish: Finish = { counted: false, guided: false };
  await updateProfile((p) => {
    trail.length = 0;
    const applied = applyFinish(p, task, todayIso(), trail);
    finish = applied.finish;
    return applied.profile;
  });
  await logEvidence(await currentSessionId(), trail);
  return { ok: true, result, finish: { ...finish, why: answering ? "" : task.why } };
}

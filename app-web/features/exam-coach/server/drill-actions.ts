"use server";

import { seededRng, shuffled } from "@/lib/domain/utme/random";
import { openObjectiveSet, type ObjectiveSet } from "@/features/ssce/server/practice-actions";
import { utmeAccess } from "@/lib/server/utme/access";
import { publicQuestions, subjectPool } from "@/lib/server/utme/bank";
import { answeredSet } from "@/lib/server/utme/service";

const DRILL_SIZE = 10;


/**
 * Ten JAMB-style questions in one of the student's UTME subjects for a timed drill, unseen first. Passage groups
 * stay out of a short set. Answers go through the ordinary UTME practice action, so they count like any practice.
 */
export async function openUtmeDrill(subjectId: string): Promise<{ ok: true; set: ObjectiveSet } | { ok: false; message: string }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!access.profile.utme?.subjectIds.includes(subjectId)) return { ok: false, message: "That subject is not one of yours." };
  const pool = subjectPool(subjectId).filter((q) => !q.passageId);
  if (pool.length === 0) return { ok: false, message: "No questions for this subject yet." };
  const seen = answeredSet(access.profile);
  const mixed = shuffled(pool, seededRng(`drill:${subjectId}:${Date.now()}`));
  const ordered = [...mixed.filter((q) => !seen.has(q.id)), ...mixed.filter((q) => seen.has(q.id))];
  return { ok: true, set: publicQuestions(ordered.slice(0, DRILL_SIZE).map((q) => q.id)) };
}

/** WAEC/NECO drills use the objective practice set for the subject. */
export async function openSsceDrill(subjectId: string): Promise<{ ok: true; set: ObjectiveSet } | { ok: false; message: string }> {
  return openObjectiveSet(subjectId);
}

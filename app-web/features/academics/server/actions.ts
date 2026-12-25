"use server";

import { revalidatePath } from "next/cache";
import { getSubject } from "@/lib/content/loader";
import { getSsceContent } from "@/lib/content/ssce";
import { parseAcademics, parseTermResults } from "@/lib/domain/academic-planning/schema";
import type { AcademicsState, TermResultsState } from "@/lib/domain/academic-planning/types";
import { isUsableScale } from "@/lib/server/academics/service";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

export type SaveResult = { ok: true; savedAt: string } | { ok: false; message: string };

/** A course or subject link is kept only when it names real content; the rest of the entry stays as typed. */
const realSubject = (id: string | undefined) => (id && getSubject(id) ? id : undefined);

/**
 * Saves the student's whole results state at once (the page edits it locally so every figure updates live). The
 * browser's copy is checked in full; GPA, CGPA and targets are never stored, only worked out on read.
 */
export async function saveAcademics(input: unknown): Promise<SaveResult> {
  const profile = await readProfile();
  if (!profile?.onboarded) return { ok: false, message: "Finish setting up your profile first." };
  if (profile.educationLevel !== "undergraduate") return { ok: false, message: "The GPA planner is for university students." };
  const parsed = parseAcademics(input);
  if (!parsed) return { ok: false, message: "Something in those results doesn't look right. Check the units and grades, then try again." };
  if (!isUsableScale(parsed.scaleId, parsed.customScale)) return { ok: false, message: "Choose a grading scale first." };

  const savedAt = new Date().toISOString();
  const academics: AcademicsState = {
    // A custom scale is kept even while a content scale is chosen, so switching back loses nothing.
    ...parsed,
    semesters: parsed.semesters.map((s) => ({ ...s, results: s.results.map((r) => ({ ...r, courseId: realSubject(r.courseId) })) })),
    updatedAt: savedAt,
  };
  await updateProfile((current) => ({ ...current, academics }));
  revalidatePath("/planner");
  revalidatePath("/report");
  return { ok: true, savedAt };
}

export async function saveTermResults(input: unknown): Promise<SaveResult> {
  const profile = await readProfile();
  if (!profile?.onboarded) return { ok: false, message: "Finish setting up your profile first." };
  if (profile.educationLevel !== "secondary") return { ok: false, message: "Term results are for secondary school students." };
  const parsed = parseTermResults(input);
  if (!parsed) return { ok: false, message: "Something in those scores doesn't look right. Scores go from 0 to 100." };

  const grades = new Set((getSsceContent().exam?.grades ?? []).map((g) => g.grade));
  const savedAt = new Date().toISOString();
  const termResults: TermResultsState = {
    terms: parsed.terms.map((t) => ({ ...t, results: t.results.map((r) => ({ ...r, subjectId: realSubject(r.subjectId) })) })),
    ssceTargets: Object.fromEntries(Object.entries(parsed.ssceTargets ?? {}).filter(([id, grade]) => realSubject(id) && grades.has(grade))),
    updatedAt: savedAt,
  };
  // The school's own cards are never taken from the browser: what is kept stays as it is.
  await updateProfile((current) => {
    const fromSchool = current.termResults?.fromSchool;
    return { ...current, termResults: fromSchool ? { ...termResults, fromSchool } : termResults };
  });
  revalidatePath("/report");
  return { ok: true, savedAt };
}

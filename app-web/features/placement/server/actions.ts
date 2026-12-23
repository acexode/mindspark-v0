"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { idSlug } from "@/lib/content/loader";
import { readPlacement, sittingFor } from "@/lib/domain/placement/state";
import type { SubjectPlacement } from "@/lib/domain/placement/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { readProfile, updateProfile } from "@/lib/server/profile/store";
import { placeableSubject, questionView, withAnswer, type PlacementQuestionView } from "@/lib/server/placement/service";

const withEntry = (profile: StudentProfile, subjectId: string, change: (entry: SubjectPlacement) => SubjectPlacement): StudentProfile => {
  const state = readPlacement(profile.placement);
  return { ...profile, placement: { ...state, [subjectId]: change(state[subjectId] ?? {}) } };
};

function refresh() {
  for (const path of ["/home", "/library", "/practice", "/progress", "/planner"]) revalidatePath(path, path === "/library" ? "layout" : "page");
}

async function subjectFor(subjectId: string) {
  const profile = await readProfile();
  return profile?.onboarded ? placeableSubject(profile, subjectId) : null;
}

/** Starts a check, or carries on with the one under way. An earlier result stands until the new check is finished. */
export async function startPlacement(subjectId: string): Promise<void> {
  const subject = await subjectFor(subjectId);
  if (!subject) redirect("/home");
  await updateProfile((profile) =>
    withEntry(profile, subject.id, (entry) =>
      sittingFor(entry, profile.classLevel)
        ? entry
        : { ...entry, declined: undefined, sitting: { seed: randomUUID(), classLevel: profile.classLevel, startedAt: new Date().toISOString(), answers: [] } },
    ),
  );
  redirect(`/placement/${idSlug(subject.id)}` as Route);
}

export type PlacementStep = { ok: true; next: PlacementQuestionView | null } | { ok: false };

/**
 * Answers the question on screen (`optionId` null: "I haven't learnt this") and returns the next one, or null when the
 * check is over. Nobody is told right or wrong on the way: this looks for a starting point, not a mark. Nothing but the
 * placement state changes (see CLAUDE.md, Placement check, for why the answers are not practice evidence).
 */
export async function answerPlacement(input: { subjectId: string; questionId: string; optionId: string | null }): Promise<PlacementStep> {
  const subject = await subjectFor(input.subjectId);
  if (!subject) return { ok: false };
  const saved = await updateProfile((profile) => {
    const entry = readPlacement(profile.placement)[subject.id] ?? {};
    const next = withAnswer(entry, subject, profile.classLevel, { questionId: input.questionId, optionId: input.optionId }, new Date());
    return next === entry ? profile : withEntry(profile, subject.id, () => next);
  });
  const entry = readPlacement(saved.placement)[subject.id];
  const sitting = sittingFor(entry, saved.classLevel);
  if (sitting) return { ok: true, next: questionView(subject, sitting) };
  if (!entry?.result) return { ok: false };
  refresh();
  return { ok: true, next: null };
}

/** "Start from the beginning": the usual order, no more offers in this class, and any earlier starting point is dropped. */
export async function startFromBeginning(subjectId: string): Promise<void> {
  const subject = await subjectFor(subjectId);
  if (!subject) return;
  await updateProfile((profile) =>
    withEntry(profile, subject.id, () => ({ declined: { classLevel: profile.classLevel, at: new Date().toISOString() } })),
  );
  refresh();
}

export async function startFromBeginningAndOpen(subjectId: string): Promise<void> {
  await startFromBeginning(subjectId);
  redirect(`/library/${idSlug(subjectId)}` as Route);
}

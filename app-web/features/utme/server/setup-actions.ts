"use server";

import { getUtmeContent, readyUtmeSubjects } from "@/lib/content/utme";
import { defaultExamDate } from "@/lib/domain/utme/evidence";
import type { UtmeState } from "@/lib/domain/utme/types";
import { updateProfile } from "@/lib/server/profile/store";
import { utmeAccess } from "@/lib/server/utme/access";
import { todayIso } from "@/lib/server/utme/service";

export interface SetupInput {
  courseId?: string;
  /** The three subjects besides English. */
  subjectIds: string[];
  examDate: string;
  weekdayMinutes: number;
  weekendMinutes: number;
}

export type SetupResult = { ok: true } | { ok: false; message: string };

const MINUTES = new Set([20, 30, 45, 60, 90, 120]);

/** Creates or updates UTME prep. Changing subjects keeps evidence; it is keyed by syllabus line, not by subject. */
export async function saveUtmeSetup(input: SetupInput): Promise<SetupResult> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };

  const content = getUtmeContent();
  const english = content.exam?.compulsorySubjectId ?? "sec.english";
  const ready = new Set(readyUtmeSubjects(content).map((s) => s.subjectId));
  const chosen = [...new Set(input.subjectIds)].filter((id) => id !== english);

  if (chosen.length !== 3) return { ok: false, message: "Pick exactly three subjects besides Use of English." };
  if (!ready.has(english) || chosen.some((id) => !ready.has(id))) return { ok: false, message: "One of those subjects is not ready for UTME prep yet." };
  if (input.courseId && !content.combinations?.courses.some((c) => c.id === input.courseId)) return { ok: false, message: "Unknown course." };

  const today = todayIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.examDate) || input.examDate <= today) return { ok: false, message: "Choose an exam date in the future." };
  if (!MINUTES.has(input.weekdayMinutes) || !MINUTES.has(input.weekendMinutes)) return { ok: false, message: "Choose your study time from the list." };

  const subjectIds = [english, ...chosen];
  await updateProfile((profile) => {
    const previous = profile.utme;
    const subjectsChanged = previous && previous.subjectIds.join() !== subjectIds.join();
    const utme: UtmeState = {
      lineStats: {},
      mocks: [],
      reviewQueue: [],
      planDays: {},
      setupAt: new Date().toISOString(),
      ...previous,
      courseId: input.courseId,
      subjectIds,
      examDate: input.examDate,
      minutesPerDay: { weekday: input.weekdayMinutes, weekend: input.weekendMinutes },
      // New subjects need a new diagnostic before targets mean anything.
      ...(subjectsChanged ? { targets: undefined, diagnosticAt: undefined, todaySet: undefined } : {}),
    };
    return { ...profile, utme };
  });
  return { ok: true };
}

export async function suggestedExamDate(): Promise<string> {
  const access = await utmeAccess();
  const monthDay = getUtmeContent().exam?.defaultExamMonthDay;
  return defaultExamDate(access.ok ? access.profile.classLevel : "SS3", todayIso(), monthDay);
}

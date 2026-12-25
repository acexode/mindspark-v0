"use server";

import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { cleanAnswers, cleanTicks, hasOwnMarking, markQuestion, tallyOf } from "@/lib/domain/igcse/score";
import type { Tally } from "@/lib/domain/igcse/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { igcseAccess } from "@/lib/server/igcse/access";
import { questionsById } from "@/lib/server/igcse/bank";
import { markedParts, type MarkedPart } from "@/lib/server/igcse/marked";
import { igcseStateOf, withPractice } from "@/lib/server/igcse/record";
import { updateProfile } from "@/lib/server/profile/store";
import { todayIso } from "@/lib/server/utme/service";

type Failed = { ok: false; message: string };
export type PracticeMarked = { ok: true; tally: Tally; parts: MarkedPart[]; /** Nothing left for the student to tick: it is saved. */ saved: boolean };
/** Answers that could not be read, by part, with how to write them. Nothing has been marked. */
export type PracticeRetype = { ok: true; retype: Record<string, string> };

/** A question left with its ticks undone counts as it stands: the computer's marks only. */
function settleOpen(profile: StudentProfile, today: string, into: EvidenceEvent[]): StudentProfile {
  const { open, ...state } = igcseStateOf(profile);
  if (!open) return profile;
  const question = questionsById([open.questionId])[0];
  return question ? withPractice(profile, question, open.marks, {}, today, into) : { ...profile, igcse: state };
}

/** Marks one written question. The working comes back only now; what is typed can't be changed after that. */
export async function markIgcsePractice(questionId: string, raw: Record<string, string>): Promise<PracticeMarked | PracticeRetype | Failed> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const question = questionsById([questionId])[0];
  if (!question) return { ok: false, message: "We can't find that question." };
  const answers = cleanAnswers([question], raw);
  const marks = markQuestion(question, answers);
  const unread = Object.entries(marks).filter(([, mark]) => mark.verdict === "unreadable");
  if (unread.length > 0 && igcseStateOf(access.profile).open?.questionId !== questionId) return { ok: true, retype: Object.fromEntries(unread.map(([key, mark]) => [key, mark.note ?? ""])) };

  const own = hasOwnMarking(question, marks);
  const today = todayIso();
  const trail: EvidenceEvent[] = [];
  let standing = marks;
  let saved = !own;
  await updateProfile((current) => {
    trail.length = 0;
    const open = igcseStateOf(current).open;
    if (open?.questionId === questionId) {
      // Marked already, perhaps in another tab: the first answers stand.
      standing = open.marks;
      saved = false;
      return current;
    }
    const profile = settleOpen(current, today, trail);
    if (!own) return withPractice(profile, question, marks, {}, today, trail);
    return { ...profile, igcse: { ...igcseStateOf(profile), open: { questionId, answers, marks, at: new Date().toISOString() } } };
  });
  await logEvidence(access.profileId, trail);
  return { ok: true, tally: tallyOf([question], standing, {}), parts: markedParts(question, standing), saved };
}

/** Saves the method marks ticked, and counts the question as course practice. */
export async function saveIgcsePractice(questionId: string, ticks: Record<string, number[]>): Promise<{ ok: true; tally: Tally } | Failed> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const question = questionsById([questionId])[0];
  const today = todayIso();
  const trail: EvidenceEvent[] = [];
  let tally: Tally | null = null;
  await updateProfile((current) => {
    trail.length = 0;
    const open = igcseStateOf(current).open;
    if (!question || open?.questionId !== questionId) return current;
    const clean = cleanTicks(question, open.marks, ticks);
    tally = tallyOf([question], open.marks, clean);
    return withPractice(current, question, open.marks, clean, today, trail);
  });
  if (!tally) return { ok: false, message: "This question has already been saved." };
  await logEvidence(access.profileId, trail);
  return { ok: true, tally };
}

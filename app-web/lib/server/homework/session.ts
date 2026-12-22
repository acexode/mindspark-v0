import "server-only";
import { getQuestionById, getQuestions } from "@/lib/content/loader";
import { CHECK_COUNT, PRACTICE_COUNT, eligible, needsCheck, pickBank } from "@/lib/domain/homework/bank";
import { sessionTitle, type ExtractedQuestion } from "@/lib/domain/homework/extract";
import type { HomeworkItem, HomeworkMapping, HomeworkSession } from "@/lib/domain/homework/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { TutorProvider } from "@/lib/server/ai/providers";
import { mapQuestions } from "./map";
import type { ReadResult } from "./read";
import { NEVER, changeHomework, saveNewHomework } from "./store";

/**
 * Starting a homework session and confirming its questions. Reading happens before (read.ts); the student then
 * checks the list, and only on confirming are the questions placed in the curriculum and bank questions chosen.
 */
export async function startSession(profileId: string, read: ReadResult, now = new Date()): Promise<HomeworkSession> {
  const session: HomeworkSession = {
    id: `hw-${crypto.randomUUID().slice(0, 12)}`,
    createdAt: now.toISOString(),
    deadline: NEVER,
    title: sessionTitle(read.questions, read.fileName),
    source: read.source,
    fileName: read.fileName,
    stage: "confirm",
    readBy: read.readBy,
    items: read.questions.map((q, i) => newItem(q, i)),
  };
  await saveNewHomework(profileId, session);
  return session;
}

function newItem(q: ExtractedQuestion, i: number): HomeworkItem {
  return { id: `q${i + 1}`, label: q.label, text: q.text, mapping: null, turns: [] };
}

type BankProfile = Pick<StudentProfile, "mastery" | "answeredQuestionIds">;

/** The check (only when mastery there is low or untested) and the practice set for a mapped question. */
export function bankFor(item: Pick<HomeworkItem, "id" | "text">, mapping: HomeworkMapping | null, profile: BankProfile, sessionId: string): Pick<HomeworkItem, "check" | "practice"> {
  if (!mapping) return { check: undefined, practice: undefined };
  const pool = eligible(getQuestions(mapping.subtopicId), item.text);
  const answered = profile.answeredQuestionIds[mapping.subtopicId] ?? [];
  const seed = `${sessionId}:${item.id}:${mapping.subtopicId}`;
  const checkIds = needsCheck(profile.mastery[mapping.subtopicId]) && pool.length >= CHECK_COUNT + 1 ? pickBank(pool, { count: CHECK_COUNT, seed, answered, easyFirst: true }) : [];
  const practiceIds = pickBank(pool, { count: PRACTICE_COUNT, seed: `${seed}:practice`, answered, exclude: checkIds });
  return {
    check: checkIds.length === CHECK_COUNT ? { questionIds: checkIds, answered: {} } : undefined,
    practice: practiceIds.length > 0 ? { questionIds: practiceIds, answered: {} } : undefined,
  };
}

export type ConfirmResult = { ok: true; session: HomeworkSession } | { ok: false; message: string };

export async function confirmSession(
  profileId: string,
  id: string,
  questions: readonly ExtractedQuestion[],
  profile: BankProfile & Pick<StudentProfile, "selectedSubjectIds" | "educationLevel">,
  options: { providers?: readonly TutorProvider[] } = {},
): Promise<ConfirmResult> {
  // The model call comes first, outside the session's lock.
  const mappings = await mapQuestions(
    questions.map((q) => q.text),
    profile,
    options,
  );
  const session = await changeHomework(profileId, id, (current) => {
    if (current.stage !== "confirm") return null;
    const items = questions.map((q, i) => {
      const item = newItem(q, i);
      const mapping = mappings[i] ?? null;
      return { ...item, mapping, ...bankFor(item, mapping, profile, current.id) };
    });
    return { ...current, stage: "working", title: current.fileName ? current.title : sessionTitle(questions), items };
  });
  if (!session) return { ok: false, message: "That homework could not be found." };
  if (session.stage !== "working") return { ok: false, message: "These questions are already confirmed." };
  return { ok: true, session };
}

/** "Not this?": the student puts the question under another subtopic, one the matcher offered. */
export async function chooseSubtopic(profileId: string, id: string, itemId: string, subtopicId: string, profile: BankProfile): Promise<HomeworkSession | null> {
  return changeHomework(profileId, id, (session) => {
    const item = session.items.find((i) => i.id === itemId);
    if (!item?.mapping) return null;
    const offered = [item.mapping.subtopicId, ...item.mapping.alternatives];
    if (!offered.includes(subtopicId) || subtopicId === item.mapping.subtopicId) return null;
    const mapping: HomeworkMapping = { subtopicId, by: "student", alternatives: offered.filter((s) => s !== subtopicId).slice(0, 3) };
    const next = { ...item, mapping, ...bankFor(item, mapping, profile, session.id) };
    return { ...session, items: session.items.map((i) => (i.id === itemId ? next : i)) };
  });
}

export async function skipCheck(profileId: string, id: string, itemId: string): Promise<HomeworkSession | null> {
  return changeHomework(profileId, id, (session) => {
    const item = session.items.find((i) => i.id === itemId);
    if (!item?.check || item.check.skipped) return null;
    const next = { ...item, check: { ...item.check, skipped: true } };
    return { ...session, items: session.items.map((i) => (i.id === itemId ? next : i)) };
  });
}

/**
 * Whether a bank question belongs to this homework question's check or practice, so only those can be answered
 * from here; and records the first answer to each. Grading itself is the ordinary practice action's.
 */
export function bankSetOf(item: HomeworkItem, questionId: string): "check" | "practice" | null {
  if (item.check?.questionIds.includes(questionId)) return "check";
  if (item.practice?.questionIds.includes(questionId)) return "practice";
  return null;
}

export async function recordBankAnswer(profileId: string, id: string, itemId: string, questionId: string, correct: boolean): Promise<void> {
  await changeHomework(profileId, id, (session) => {
    const item = session.items.find((i) => i.id === itemId);
    const set = item ? bankSetOf(item, questionId) : null;
    if (!item || !set || !getQuestionById(questionId)) return null;
    const current = item[set]!;
    if (questionId in current.answered) return null;
    const next = { ...item, [set]: { ...current, answered: { ...current.answered, [questionId]: correct } } };
    return { ...session, items: session.items.map((i) => (i.id === itemId ? next : i)) };
  });
}

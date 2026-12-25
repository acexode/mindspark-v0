"use server";

import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { buildPaper, minutesFor } from "@/lib/domain/igcse/build-paper";
import { partKey } from "@/lib/domain/igcse/boxes";
import { cleanAnswers, cleanTicks, markPart, markQuestion, sectionTallies, tallyOf } from "@/lib/domain/igcse/score";
import type { SectionTally, Tally } from "@/lib/domain/igcse/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { igcseAccess } from "@/lib/server/igcse/access";
import { igcseCourse, paperOf, poolOf, questionsById } from "@/lib/server/igcse/bank";
import { markedParts, type MarkedPart } from "@/lib/server/igcse/marked";
import { activeIgcsePaper, GRACE_MS, listIgcsePapers, saveIgcsePaper, updateIgcsePaperWith, type IgcsePaperSession } from "@/lib/server/igcse/paper-store";
import { applyDecided, igcseStateOf, settleQuestions, withPaper } from "@/lib/server/igcse/record";
import { updateProfile } from "@/lib/server/profile/store";
import { todayIso } from "@/lib/server/utme/service";

type Failed = { ok: false; message: string };
const NOT_FOUND: Failed = { ok: false, message: "We can't find that paper." };
/** Papers whose questions a new one keeps away from, while others remain. */
const RECENT_PAPERS = 4;

/** Builds a paper. A timed one starts its clock now (one already running is opened instead); a printed one has none here. */
export async function startIgcsePaper(subjectId: string, paperId: string, kind: "timed" | "print"): Promise<{ ok: true; id: string } | Failed> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (kind === "timed") {
    const running = await activeIgcsePaper(access.profileId);
    if (running) return { ok: true, id: running.id };
  }
  const course = igcseCourse(subjectId);
  const paper = course && paperOf(course, paperId);
  if (!course || !paper) return { ok: false, message: "That paper isn't ready yet." };

  const past = [...(await listIgcsePapers(access.profileId)).map((s) => ({ id: s.id, at: s.startedAt, questionIds: s.questionIds })), ...igcseStateOf(access.profile).papers];
  const recent = [...new Map(past.map((p) => [p.id, p])).values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT_PAPERS).flatMap((p) => p.questionIds);
  const id = crypto.randomUUID();
  const built = buildPaper({ calculator: paper.calculator, marks: paper.marks, weights: Object.fromEntries(course.syllabus.sections.map((s) => [s.id, s.weight])) }, poolOf(course), id, recent);
  if (built.questionIds.length === 0) return { ok: false, message: "There are no questions for this paper yet." };

  const now = Date.now();
  const minutes = minutesFor(built.marks, paper);
  await saveIgcsePaper(access.profileId, {
    id,
    kind: kind === "print" ? "print" : "timed",
    subjectId,
    paperId,
    questionIds: built.questionIds,
    outOf: built.marks,
    minutes,
    short: built.short,
    startedAt: new Date(now).toISOString(),
    deadline: new Date(kind === "print" ? now - GRACE_MS : now + minutes * 60_000).toISOString(),
    answers: {},
    flagged: [],
  });
  return { ok: true, id };
}

/** A printed paper waits for its answers as long as the student likes, until its mark scheme is opened. */
const takesAnswers = (session: IgcsePaperSession | null): session is IgcsePaperSession =>
  Boolean(session && !session.submittedAt && (session.kind === "print" ? !session.schemeOpenedAt : Date.now() <= Date.parse(session.deadline) + GRACE_MS));

function accept(session: IgcsePaperSession, answers: unknown, flagged: unknown): void {
  session.answers = cleanAnswers(questionsById(session.questionIds), answers);
  session.flagged = Array.isArray(flagged) ? session.questionIds.filter((id) => flagged.includes(id)) : [];
}

export async function saveIgcseProgress(id: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean }> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false };
  return updateIgcsePaperWith<{ ok: boolean }>(access.profileId, id, (session) => {
    if (!takesAnswers(session)) return { result: { ok: false } };
    accept(session, answers, flagged);
    return { result: { ok: true }, write: session };
  });
}

/** Applies what a change to a marked paper means for the profile: its marks, and practice for questions now decided. */
async function writeBack(profileId: string, session: IgcsePaperSession, decided: ReturnType<typeof settleQuestions>, first: boolean): Promise<void> {
  const course = igcseCourse(session.subjectId);
  if (!course) return;
  const today = todayIso();
  const trail: EvidenceEvent[] = [];
  await updateProfile((current) => {
    trail.length = 0;
    return applyDecided(withPaper(current, session, course, today, !first), decided, today, trail);
  });
  await logEvidence(profileId, [...trail, ...(first ? [{ k: "exam" as const, at: session.submittedAt!, session: session.id, kind: "igcse-paper" }] : [])]);
}

type Changed = { session: IgcsePaperSession; decided: ReturnType<typeof settleQuestions> };

/** Hands in and marks. `answers` null: time ran out with the page closed, so the answers saved last are marked. */
export async function submitIgcsePaper(id: string, answers: Record<string, string> | null, flagged: string[]): Promise<{ ok: boolean; message?: string }> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const result = await updateIgcsePaperWith<Changed | { ok: boolean; message?: string }>(access.profileId, id, (session) => {
    if (!session) return { result: NOT_FOUND };
    if (session.submittedAt) return { result: { ok: true } };
    if (session.schemeOpenedAt) return { result: { ok: false, message: "You have opened this paper's mark scheme, so it can't be marked here." } };
    if (answers === null && takesAnswers(session)) return { result: { ok: false, message: "This paper is still running." } };
    const now = Date.now();
    if (answers && takesAnswers(session)) accept(session, answers, flagged);
    session.marks = Object.assign({}, ...questionsById(session.questionIds).map((q) => markQuestion(q, session.answers)));
    session.ticks = {};
    session.submittedAt = new Date(now).toISOString();
    session.secondsUsed = session.kind === "print" ? 0 : Math.round((Math.min(now, Date.parse(session.deadline)) - Date.parse(session.startedAt)) / 1000);
    return { result: { session, decided: settleQuestions(session) }, write: session };
  });
  if (!("session" in result)) return result;
  await writeBack(access.profileId, result.session, result.decided, true);
  return { ok: true };
}

type Marked = { ok: true; tally: Tally; sections: SectionTally[]; finished: boolean };

/** One change to a paper already handed in, while its marking is still open. */
async function changeMarking(id: string, change: (session: IgcsePaperSession) => string | null): Promise<(Marked & { session: IgcsePaperSession }) | Failed> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const result = await updateIgcsePaperWith<Changed | Failed>(access.profileId, id, (session) => {
    if (!session?.submittedAt || !session.marks) return { result: NOT_FOUND };
    if (session.finished) return { result: { ok: false, message: "You have finished marking this paper." } };
    const problem = change(session);
    if (problem) return { result: { ok: false, message: problem } };
    return { result: { session, decided: settleQuestions(session) }, write: session };
  });
  if (!("session" in result)) return result;
  const { session, decided } = result;
  await writeBack(access.profileId, session, decided, false);
  const { marks = {}, ticks = {} } = session;
  const questions = questionsById(session.questionIds);
  return { ok: true, session, tally: tallyOf(questions, marks, ticks), sections: sectionTallies(questions, marks, ticks, igcseCourse(session.subjectId)?.codes ?? new Map()), finished: session.finished ?? false };
}

const strip = (result: Awaited<ReturnType<typeof changeMarking>>): Marked | Failed => (result.ok ? { ok: true, tally: result.tally, sections: result.sections, finished: result.finished } : result);

/** The lines of one question's working the student has on their own page. Lines that can't be ticked are left out here. */
export async function tickIgcseWorking(id: string, questionId: string, ticks: Record<string, number[]>): Promise<Marked | Failed> {
  const result = await changeMarking(id, (session) => {
    const question = session.questionIds.includes(questionId) ? questionsById([questionId])[0] : undefined;
    if (!question) return "That question isn't on this paper.";
    const kept = Object.entries(session.ticks ?? {}).filter(([key]) => !key.startsWith(`${questionId}/`));
    session.ticks = { ...Object.fromEntries(kept), ...cleanTicks(question, session.marks!, ticks) };
    return null;
  });
  return strip(result);
}

/** An answer we could not read, typed again. It is marked like any other, and only then is its working shown. */
export async function retypeIgcseAnswer(id: string, questionId: string, label: string, answers: Record<string, string>): Promise<(Marked & { part: MarkedPart }) | Failed> {
  const result = await changeMarking(id, (session) => {
    const question = session.questionIds.includes(questionId) ? questionsById([questionId])[0] : undefined;
    const part = question?.parts.find((p) => p.label === label);
    const key = partKey(questionId, label);
    if (!question || !part || session.marks![key]?.verdict !== "unreadable") return "That answer has already been marked.";
    const typed = cleanAnswers([{ id: questionId, parts: [part] }], answers);
    const mark = markPart(questionId, part, typed);
    if (mark.verdict === "unreadable") return "We still can't read that. The note under the box shows how to write it.";
    session.answers = { ...Object.fromEntries(Object.entries(session.answers).filter(([box]) => !box.startsWith(`${key}/`))), ...typed };
    session.marks = { ...session.marks, [key]: mark };
    return null;
  });
  if (!result.ok) return result;
  const part = questionsById([questionId]).flatMap((q) => markedParts(q, result.session.marks!)).find((p) => p.label === label);
  return part ? { ok: true, tally: result.tally, sections: result.sections, finished: result.finished, part } : NOT_FOUND;
}

/** "I've finished marking": the marks stand, and every question not yet counted as practice is counted now. */
export async function finishIgcseMarking(id: string): Promise<Marked | Failed> {
  return strip(
    await changeMarking(id, (session) => {
      session.finished = true;
      return null;
    }),
  );
}

/** Opens a printed paper's mark scheme. From then on the student marks it by hand, and nothing from it is recorded here. */
export async function openIgcseScheme(id: string): Promise<{ ok: boolean }> {
  const access = await igcseAccess();
  if (!access.ok) return { ok: false };
  return updateIgcsePaperWith<{ ok: boolean }>(access.profileId, id, (session) => {
    if (!session || (session.kind === "timed" && !session.submittedAt)) return { result: { ok: false } };
    if (session.submittedAt || session.schemeOpenedAt) return { result: { ok: true } };
    session.schemeOpenedAt = new Date().toISOString();
    return { result: { ok: true }, write: session };
  });
}

/** For a paper whose time ran out with the page closed: marks what was saved last. */
export async function submitSavedIgcsePaper(id: string): Promise<{ ok: boolean }> {
  return submitIgcsePaper(id, null, []);
}

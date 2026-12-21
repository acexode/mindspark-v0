"use server";

import { getQuestionById } from "@/lib/content/loader";
import { getSsceContent, ssceSubject } from "@/lib/content/ssce";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import type { SsceMockSummary } from "@/lib/domain/ssce/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { buildPaper } from "@/lib/domain/utme/blueprint";
import { seededRng } from "@/lib/domain/utme/random";
import { logEvidence } from "@/lib/server/evidence/store";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { paperSubtopics } from "@/lib/server/exams/paper";
import { acceptProgress, acceptView, masterySnapshot } from "@/lib/server/exams/progress";
import { updateProfile } from "@/lib/server/profile/store";
import { ssceAccess } from "@/lib/server/ssce/access";
import { objectivePool } from "@/lib/server/ssce/bank";
import { activeSsceMock, GRACE_MS, saveSsceMock, updateSsceMockWith, type SsceMockSession } from "@/lib/server/ssce/mock-store";
import { applySsceAnswer, ssceStateOf } from "@/lib/server/ssce/record";
import { answeredSet, todayIso } from "@/lib/server/utme/service";

export type StartResult = { ok: true; id: string } | { ok: false; message: string };

/** Starts a timed objective paper for one subject. A paper already running is resumed instead. */
export async function startSsceMock(subjectId: string): Promise<StartResult> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const running = await activeSsceMock(access.profileId);
  if (running) return { ok: true, id: running.id };

  const content = getSsceContent();
  const subject = ssceSubject(subjectId, content);
  const syllabus = content.syllabi.get(subjectId);
  if (!subject || !syllabus) return { ok: false, message: "That subject is not ready for mocks yet." };

  const id = crypto.randomUUID();
  // The UTME blueprint builds any paper from syllabus lines; SSCE lines have no fixed parts, so they weigh by frequency.
  const paper = buildPaper({
    subject: { subjectId, displayName: subject.displayName, syllabus: subject.syllabus, questionCount: subject.objective.questionCount },
    syllabus,
    pool: objectivePool(subjectId),
    answered: answeredSet(access.profile),
    rng: seededRng(id),
  });
  if (paper.questionIds.length === 0) return { ok: false, message: "There are no questions for this paper yet." };

  const now = new Date();
  // A short bank gives a shorter paper; its time shrinks in proportion so the pace stays the exam's.
  const minutes = Math.max(5, Math.round((subject.objective.minutes * paper.questionIds.length) / subject.objective.questionCount));
  await saveSsceMock(access.profileId, {
    id,
    kind: "objective",
    sections: [{ subjectId, questionIds: paper.questionIds }],
    startedAt: now.toISOString(),
    deadline: new Date(now.getTime() + minutes * 60_000).toISOString(),
    answers: {},
    flagged: [],
    shortfall: paper.shortfall.map((s) => ({ subjectId, ...s })),
  });
  return { ok: true, id };
}

/** Open to changes: there, not submitted, and inside its time plus a short grace for a slow connection. */
const isOpen = (session: SsceMockSession | null): session is SsceMockSession =>
  Boolean(session && !session.submittedAt && Date.now() <= Date.parse(session.deadline) + GRACE_MS);

/** Autosave. Refused once time is up (after a short grace for a slow connection). */
export async function saveSsceMockProgress(id: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean }> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false };
  return updateSsceMockWith<{ ok: boolean }>(access.profileId, id, (session) => {
    if (!isOpen(session)) return { result: { ok: false } };
    acceptProgress(session, answers, flagged, new Date());
    return { result: { ok: true }, write: session };
  });
}

/** "This question is now on screen", for the exam coach. The time is the server's, never the browser's. */
export async function markSsceMockView(id: string, questionId: string): Promise<{ ok: boolean }> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false };
  return updateSsceMockWith<{ ok: boolean }>(access.profileId, id, (session) => {
    if (!isOpen(session)) return { result: { ok: false } };
    return { result: { ok: true }, write: acceptView(session, questionId, new Date()) ? session : undefined };
  });
}

type Marked = { session: SsceMockSession; now: number };

/** Grades the paper on the server. Late answers are ignored and the last autosave is marked instead. */
export async function submitSsceMock(id: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean; message?: string }> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  // Marking the session happens under the session's lock; applying the marks happens under the profile's.
  const marked = await updateSsceMockWith<{ ok: boolean; message?: string } | Marked>(access.profileId, id, (session) => {
    if (!session) return { result: { ok: false, message: "Mock not found." } };
    if (session.submittedAt) return { result: { ok: true } };
    const result = markSession(session, access.profile.mastery, answers, flagged);
    return { result, write: result.session };
  });
  if (!("session" in marked)) return marked;

  const { session, now } = marked;
  const marks = session.marks ?? {};
  const section = session.sections[0];
  const summary: SsceMockSummary = {
    id: session.id,
    subjectId: section.subjectId,
    at: session.submittedAt!,
    correct: section.questionIds.filter((q) => marks[q]).length,
    total: section.questionIds.length,
    secondsUsed: Math.round((Math.min(now, Date.parse(session.deadline)) - Date.parse(session.startedAt)) / 1000),
  };
  const today = todayIso();
  const trail: EvidenceEvent[] = [];
  await updateProfile((current) => {
    let profile: StudentProfile = { ...current, ssce: ssceStateOf(current) };
    for (const qid of session.sections.flatMap((s) => s.questionIds)) {
      const question = getQuestionById(qid);
      if (!question || !(qid in marks)) continue;
      profile = applySsceAnswer(profile, question, marks[qid]!, "m", today, { opt: session.answers[qid], into: trail });
    }
    const ssce = ssceStateOf(profile);
    return { ...profile, ssce: { ...ssce, mocks: [summary, ...ssce.mocks].slice(0, 40) } };
  });
  await logEvidence(access.profileId, [...trail, { k: "exam", at: summary.at, session: session.id, kind: "ssce-objective" }]);
  // Only now the paper is submitted: nothing about patterns shows while a mock is in progress.
  await recordMisconceptions(access.profileId, trail);
  return { ok: true };
}

/** Takes the last answers (if still in time) and marks every question. */
function markSession(session: SsceMockSession, mastery: StudentProfile["mastery"], answers: Record<string, string>, flagged: string[]): Marked {
  const now = Date.now();
  if (now <= Date.parse(session.deadline) + GRACE_MS) acceptProgress(session, answers, flagged, new Date(now));
  session.masteryBefore = masterySnapshot(mastery, paperSubtopics(session));
  const marks: Record<string, boolean> = {};
  for (const qid of session.sections.flatMap((s) => s.questionIds)) {
    const question = getQuestionById(qid);
    if (!question) continue;
    const optionId = session.answers[qid];
    marks[qid] = Boolean(optionId) && gradeAnswer(question, { optionId }).correct;
  }
  session.marks = marks;
  session.submittedAt = new Date(now).toISOString();
  return { session, now };
}

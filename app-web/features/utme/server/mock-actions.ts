"use server";

import { getQuestionById } from "@/lib/content/loader";
import { getUtmeContent, utmeSubject } from "@/lib/content/utme";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { buildPaper } from "@/lib/domain/utme/blueprint";
import { seededRng } from "@/lib/domain/utme/random";
import { minutesFor, scorePaper } from "@/lib/domain/utme/scoring";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { MockKind, MockSummary } from "@/lib/domain/utme/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { acceptProgress, acceptView, masterySnapshot } from "@/lib/server/exams/progress";
import { paperSubtopics } from "@/lib/server/exams/paper";
import { updateProfile } from "@/lib/server/profile/store";
import { utmeAccess } from "@/lib/server/utme/access";
import { subjectPool } from "@/lib/server/utme/bank";
import { activeMock, GRACE_MS, saveMock, updateMockWith, type MockSession } from "@/lib/server/utme/mock-store";
import { applyGradedAnswer } from "@/lib/server/utme/record";
import { answeredSet, refreshTargets, todayIso } from "@/lib/server/utme/service";

const DIAGNOSTIC_PER_SUBJECT = 15;

export type StartResult = { ok: true; id: string } | { ok: false; message: string };

/** Starts a mock. A session already in progress is resumed instead, so a double click cannot start two. */
export async function startMock(kind: MockKind, subjectId?: string): Promise<StartResult> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const state = access.profile.utme;
  if (!state) return { ok: false, message: "Set up UTME prep first." };

  const running = await activeMock(access.profileId);
  if (running) return { ok: true, id: running.id };

  const subjectIds = kind === "subject" ? (subjectId && state.subjectIds.includes(subjectId) ? [subjectId] : []) : state.subjectIds;
  if (subjectIds.length === 0) return { ok: false, message: "That subject is not one of yours." };

  const content = getUtmeContent();
  const answered = answeredSet(access.profile);
  const id = crypto.randomUUID();
  const rng = seededRng(id);
  const sections: MockSession["sections"] = [];
  const shortfall: MockSession["shortfall"] = [];

  for (const sid of subjectIds) {
    const subject = utmeSubject(sid, content);
    const syllabus = content.syllabi.get(sid);
    if (!subject || !syllabus) return { ok: false, message: `${sid} is not ready for mocks yet.` };
    const paper = buildPaper({
      subject,
      syllabus,
      pool: subjectPool(sid),
      count: kind === "diagnostic" ? DIAGNOSTIC_PER_SUBJECT : undefined,
      answered,
      rng,
      gentle: kind === "diagnostic",
    });
    sections.push({ subjectId: sid, questionIds: paper.questionIds });
    shortfall.push(...paper.shortfall.map((s) => ({ subjectId: sid, ...s })));
  }

  const questionCount = sections.reduce((n, s) => n + s.questionIds.length, 0);
  const minutes = kind === "full" ? (content.exam?.durationMinutes ?? 120) : minutesFor(questionCount, content.exam?.durationMinutes);
  const now = new Date();
  await saveMock(access.profileId, {
    id,
    kind,
    sections,
    startedAt: now.toISOString(),
    deadline: new Date(now.getTime() + minutes * 60_000).toISOString(),
    answers: {},
    flagged: [],
    shortfall,
  });
  return { ok: true, id };
}

/** Open to changes: there, not submitted, and inside its time plus a short grace for a slow connection. */
const isOpen = (session: MockSession | null): session is MockSession =>
  Boolean(session && !session.submittedAt && Date.now() <= Date.parse(session.deadline) + GRACE_MS);

/** Autosave. Refused once time is up (after a short grace for a slow connection). */
export async function saveMockProgress(id: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false };
  return updateMockWith<{ ok: boolean }>(access.profileId, id, (session) => {
    if (!isOpen(session)) return { result: { ok: false } };
    acceptProgress(session, answers, flagged, new Date());
    return { result: { ok: true }, write: session };
  });
}

/**
 * "This question is now on screen", for the exam coach. The browser says which question, never when: the time is
 * the server's. Pings after the deadline, for other papers' questions or repeating the last one change nothing.
 */
export async function markMockView(id: string, questionId: string): Promise<{ ok: boolean }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false };
  return updateMockWith<{ ok: boolean }>(access.profileId, id, (session) => {
    if (!isOpen(session)) return { result: { ok: false } };
    return { result: { ok: true }, write: acceptView(session, questionId, new Date()) ? session : undefined };
  });
}

type Marked = { session: MockSession; now: number };

/**
 * Grades the whole paper on the server. Answers sent after the deadline are ignored and the last
 * autosave is marked instead. Every answer feeds mastery, prediction and the review queue.
 */
export async function submitMock(id: string, answers: Record<string, string>, flagged: string[]): Promise<{ ok: boolean; message?: string }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  // Marking the session happens under the session's lock; applying the marks happens under the profile's.
  const marked = await updateMockWith<{ ok: boolean; message?: string } | Marked>(access.profileId, id, (session) => {
    if (!session) return { result: { ok: false, message: "Mock not found." } };
    if (session.submittedAt) return { result: { ok: true } };
    const result = markSession(session, access.profile.mastery, answers, flagged);
    return { result, write: result.session };
  });
  if (!("session" in marked)) return marked;

  const { session, now } = marked;
  const marks = session.marks ?? {};
  const score = scorePaper(session.sections, new Set(Object.keys(marks).filter((q) => marks[q])), new Set(Object.keys(session.answers)));
  const summary: MockSummary = {
    id: session.id,
    kind: session.kind,
    at: session.submittedAt!,
    perSubject: Object.fromEntries(Object.entries(score.perSubject).map(([k, v]) => [k, { correct: v.correct, total: v.total }])),
    score: score.total,
    secondsUsed: Math.round((Math.min(now, Date.parse(session.deadline)) - Date.parse(session.startedAt)) / 1000),
  };

  const today = todayIso();
  const source = session.kind === "diagnostic" ? "d" : "m";
  const trail: EvidenceEvent[] = [];
  await updateProfile((current) => {
    let profile = current;
    for (const qid of session.sections.flatMap((s) => s.questionIds)) {
      const question = getQuestionById(qid);
      if (!question || !(qid in marks)) continue;
      const optionId = session.answers[qid];
      profile = applyGradedAnswer(profile, question, marks[qid]!, source, today, { opt: optionId, into: trail }, Boolean(optionId));
    }
    const utme = profile.utme;
    if (!utme) return profile;
    const next = { ...utme, mocks: [summary, ...utme.mocks].slice(0, 40) };
    if (session.kind === "diagnostic") next.diagnosticAt = summary.at;
    if (session.kind === "diagnostic" || session.kind === "full" || !next.targets) next.targets = refreshTargets(next, today);
    return { ...profile, utme: next };
  });
  await logEvidence(access.profileId, [...trail, { k: "exam", at: summary.at, session: session.id, kind: `utme-${session.kind}` }]);
  // Only now the paper is submitted: nothing about patterns shows while a mock is in progress.
  await recordMisconceptions(access.profileId, trail);
  return { ok: true };
}

/** Takes the last answers (if still in time) and marks every question. Pure apart from the clock. */
function markSession(session: MockSession, mastery: StudentProfile["mastery"], answers: Record<string, string>, flagged: string[]): Marked {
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

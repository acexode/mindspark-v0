import "server-only";
import { toPublicPaperQuestion, type PublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { coverage, nextQuestion, type SectionCoverage } from "@/lib/domain/igcse/coverage";
import { nextStep, type NextStep } from "@/lib/domain/igcse/next-step";
import { sectionTallies, tallyOf } from "@/lib/domain/igcse/score";
import type { PartTicks, SectionTally, Tally } from "@/lib/domain/igcse/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { lessonFor, paperOf, practicePool, questionsById, type IgcseCourse, type LessonLink } from "./bank";
import { markedParts, type MarkedPart } from "./marked";
import { listIgcsePapers, type IgcsePaperSession } from "./paper-store";
import { igcseStateOf } from "./record";

/** A paper in the hub's list: one handed in, or one printed and not typed in yet. */
export interface PastPaper {
  id: string;
  name: string;
  /** ISO timestamp. */
  at: string;
  tally: Tally | null;
  finished: boolean;
  printed: boolean;
  /** The session is still in the store, so it can be opened. */
  open: boolean;
}

export interface HubView {
  next: NextStep;
  sections: SectionCoverage[];
  papers: PastPaper[];
  running: { sessionId: string; paperId: string } | null;
}

export async function hubView(profileId: string, profile: StudentProfile, course: IgcseCourse): Promise<HubView> {
  const state = igcseStateOf(profile);
  const mine = { ...state, papers: state.papers.filter((p) => p.subjectId === course.subject.subjectId) };
  const sessions = (await listIgcsePapers(profileId)).filter((s) => s.subjectId === course.subject.subjectId);
  const now = Date.now();
  const live = sessions.find((s) => s.kind === "timed" && !s.submittedAt && now < Date.parse(s.deadline));
  const running = live ? { sessionId: live.id, paperId: live.paperId } : null;
  const sections = coverage(course.syllabus, course.questions, state);
  const nameOf = (paperId: string) => paperOf(course, paperId)?.name ?? "Paper";
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const papers: PastPaper[] = [
    ...mine.papers.map((p) => ({ id: p.id, name: nameOf(p.paperId), at: p.at, tally: p.tally, finished: p.finished, printed: byId.get(p.id)?.kind === "print", open: byId.has(p.id) })),
    // Printed and not typed in, or a timed one whose clock ran out with the page closed: opening that one marks it.
    ...sessions.filter((s) => !s.submittedAt && s !== live).map((s) => ({ id: s.id, name: nameOf(s.paperId), at: s.startedAt, tally: null, finished: false, printed: s.kind === "print", open: true })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return { next: nextStep({ papers: course.subject.papers, sections, state: { ...mine, papers: mine.papers.filter((p) => byId.has(p.id)) }, running }), sections, papers, running };
}

/** A question on a marked paper: only here do its answer and working travel to the browser. */
export interface ReviewQuestion {
  question: PublicPaperQuestion;
  parts: MarkedPart[];
  lesson: LessonLink | null;
}
export interface ReviewView {
  questions: ReviewQuestion[];
  answers: Record<string, string>;
  ticks: PartTicks;
  tally: Tally;
  sections: SectionTally[];
  finished: boolean;
}

export function reviewView(session: IgcsePaperSession, course: IgcseCourse): ReviewView {
  const questions = questionsById(session.questionIds);
  const { marks = {}, ticks = {} } = session;
  return {
    questions: questions.map((q) => ({ question: toPublicPaperQuestion(q), parts: markedParts(q, marks), lesson: lessonFor(q) })),
    answers: session.answers,
    ticks,
    tally: tallyOf(questions, marks, ticks),
    sections: sectionTallies(questions, marks, ticks, course.codes),
    finished: session.finished ?? false,
  };
}

export interface PracticeView {
  question: PublicPaperQuestion;
  lesson: LessonLink | null;
  /** Marked before the page was opened, with its method marks still to tick. */
  marked: { answers: Record<string, string>; parts: MarkedPart[]; tally: Tally } | null;
}

/** The question to practise. One left half marked comes first when it belongs here, or when nothing else was asked for. */
export function practiceView(profile: StudentProfile, course: IgcseCourse, sectionId: string | null, lineId?: string, not?: string): PracticeView | null {
  const state = igcseStateOf(profile);
  const pool = sectionId ? practicePool(course, sectionId, lineId) : [];
  const open = state.open && (!sectionId || pool.some((q) => q.id === state.open!.questionId)) ? state.open : null;
  const question = questionsById([open?.questionId ?? nextQuestion(pool, state, not) ?? ""])[0];
  if (!question) return null;
  return {
    question: toPublicPaperQuestion(question),
    lesson: lessonFor(question),
    marked: open ? { answers: open.answers, parts: markedParts(question, open.marks), tally: tallyOf([question], open.marks, {}) } : null,
  };
}

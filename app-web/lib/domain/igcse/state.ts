import { z } from "zod";
import { MAX_PAPER_RECORDS, type IgcseState, type OpenPractice, type PaperRecord, type QuestionRecord } from "./types";
import { earned, partTally, sectionTallies, tallyOf } from "./score";
import type { PaperQuestion } from "@/lib/content/paper-question-schema";
import type { PartMarks, PartTicks } from "./types";

const count = z.number().int().min(0).max(1_000_000);
const id = z.string().min(1).max(200);
const tally = z.object({ computer: count, ticked: count, outOf: count, waiting: count });
const paper = z.object({ id, subjectId: id, paperId: z.string().max(20), at: z.string().min(10).max(40), tally, sections: z.array(tally.extend({ sectionId: id })).max(30), questionIds: z.array(id).max(200), secondsUsed: count, finished: z.boolean() });
const question = z.object({ on: z.string().min(10).max(40), from: z.enum(["paper", "practice"]), times: count, parts: z.record(z.string().max(20), z.tuple([count, count])) });
const open = z.object({
  questionId: id,
  answers: z.record(z.string().max(300), z.string().max(200)),
  marks: z.record(z.string().max(300), z.object({ verdict: z.enum(["right", "nearly", "wrong", "blank", "unreadable", "own"]), marks: count, note: z.string().max(400).optional() })),
  at: z.string().max(40),
});

/** Whatever was stored or brought in, as a state every page can read: an entry that does not parse is dropped. */
export function readIgcseState(value: unknown): IgcseState {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const kept = <T>(schema: z.ZodType<T>, item: unknown): T[] => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  };
  const [opened] = kept<OpenPractice>(open, raw.open);
  return {
    startedAt: typeof raw.startedAt === "string" ? raw.startedAt : new Date(0).toISOString(),
    papers: (Array.isArray(raw.papers) ? raw.papers : []).flatMap((p) => kept<PaperRecord>(paper, p)).slice(0, MAX_PAPER_RECORDS),
    questions: Object.fromEntries(Object.entries(raw.questions && typeof raw.questions === "object" ? raw.questions : {}).slice(0, 5_000).flatMap(([key, q]) => kept<QuestionRecord>(question, q).map((parsed) => [key, parsed]))),
    ...(opened && { open: opened }),
  };
}

/** How each question went, replacing the last time. `again`: only the ticks changed, so it is still the same time. */
export function recordQuestions(state: IgcseState, questions: readonly PaperQuestion[], marks: PartMarks, ticks: PartTicks, from: QuestionRecord["from"], on: string, again = false): IgcseState {
  const next = { ...state.questions };
  for (const q of questions) {
    const before = state.questions[q.id];
    // Done again elsewhere since: the newer go is the one that says how it is going.
    if (again && before && before.from !== from) continue;
    const parts = Object.fromEntries(q.parts.map((part) => [part.label, [earned(partTally(q.id, part, marks, ticks)), part.marks] as [number, number]]));
    next[q.id] = again && before ? { ...before, parts } : { on, from, times: (before?.times ?? 0) + 1, parts };
  }
  return { ...state, questions: next };
}

export interface MarkedPaper {
  id: string;
  subjectId: string;
  paperId: string;
  submittedAt: string;
  secondsUsed: number;
  marks: PartMarks;
  ticks: PartTicks;
  finished: boolean;
}

/** Writes or rewrites one paper's line in the list, newest first. */
export function recordPaper(state: IgcseState, paperDone: MarkedPaper, questions: readonly PaperQuestion[], sectionOfCode: ReadonlyMap<string, string>): IgcseState {
  const { marks, ticks } = paperDone;
  const record: PaperRecord = {
    id: paperDone.id,
    subjectId: paperDone.subjectId,
    paperId: paperDone.paperId,
    at: paperDone.submittedAt,
    tally: tallyOf(questions, marks, ticks),
    sections: sectionTallies(questions, marks, ticks, sectionOfCode),
    questionIds: questions.map((q) => q.id),
    secondsUsed: paperDone.secondsUsed,
    finished: paperDone.finished,
  };
  const at = state.papers.findIndex((p) => p.id === record.id);
  const papers = at === -1 ? [record, ...state.papers] : state.papers.map((p, i) => (i === at ? record : p));
  return { ...state, papers: papers.slice(0, MAX_PAPER_RECORDS) };
}

/** Marks of one question's record, all parts together. */
export const recordTotal = (record: QuestionRecord): { got: number; outOf: number } => Object.values(record.parts).reduce((sum, [got, outOf]) => ({ got: sum.got + got, outOf: sum.outOf + outOf }), { got: 0, outOf: 0 });


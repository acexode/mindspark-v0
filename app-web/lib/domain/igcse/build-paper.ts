import { apportion, seededRng, type Rng } from "@/lib/domain/utme/random";

/** Builds a paper the shape of the real one from our written questions. Pure: the same seed gives the same paper. */
export interface PoolQuestion {
  id: string;
  subtopicId: string;
  marks: number;
  difficulty: 1 | 2 | 3;
  calculator: "no" | "yes" | "either";
  /** Marks from each section of the syllabus. */
  sections: Record<string, number>;
}

export interface PaperShape {
  /** The paper allows a calculator. */
  calculator: boolean;
  marks: number;
  /** About how many marks each section should have. */
  weights: Record<string, number>;
}

export interface BuiltPaper {
  questionIds: string[];
  marks: number;
  /** There were too few questions for a full paper. */
  short: boolean;
}

/** How far from the full marks a paper may be. */
const MARGIN = 2;
const TRIES = 60;

export const allowedOn = (question: Pick<PoolQuestion, "calculator">, calculator: boolean): boolean => question.calculator === "either" || question.calculator === (calculator ? "yes" : "no");

interface Draft {
  chosen: PoolQuestion[];
  marks: number;
  cost: number;
}

/** One go at filling the paper: always the question that best fills the sections still short of marks, with a little chance. */
function fill(pool: readonly PoolQuestion[], shape: PaperShape, age: ReadonlyMap<string, number>, rng: Rng): Draft {
  const need = apportion(shape.weights, shape.marks);
  const left = new Set(pool);
  const lessons = new Map<string, number>();
  const chosen: PoolQuestion[] = [];
  let marks = 0;
  while (marks < shape.marks) {
    const fits = [...left].filter((q) => marks + q.marks <= shape.marks + MARGIN);
    // A question from a recent paper comes back only when nothing else fits, the oldest first.
    const fresh = fits.filter((q) => !age.has(q.id));
    const from = fresh.length > 0 ? fresh : fits;
    if (from.length === 0) break;
    const value = (q: PoolQuestion) => {
      const useful = Object.entries(q.sections).reduce((n, [id, m]) => n + Math.min(m, Math.max(0, need[id] ?? 0)), 0) / q.marks;
      return useful - (lessons.get(q.subtopicId) ?? 0) * 0.6 + (age.get(q.id) ?? 0) * 0.5 + rng() * 0.5;
    };
    const best = from.map((q) => ({ q, v: value(q) })).reduce((a, b) => (b.v > a.v ? b : a)).q;
    left.delete(best);
    chosen.push(best);
    marks += best.marks;
    lessons.set(best.subtopicId, (lessons.get(best.subtopicId) ?? 0) + 1);
    for (const [id, m] of Object.entries(best.sections)) need[id] = (need[id] ?? 0) - m;
  }
  const uneven = Object.values(need).reduce((n, m) => n + Math.abs(m), 0);
  const repeated = [...lessons.values()].reduce((n, times) => n + times - 1, 0);
  const seen = chosen.filter((q) => age.has(q.id)).length;
  return { chosen, marks, cost: Math.abs(shape.marks - marks) * 4 + uneven + repeated * 2 + seen * 1000 };
}

const mainSection = (q: PoolQuestion) => Object.entries(q.sections).reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0])[0];

/** Short ones first and long ones last, and where the lengths allow, not two running on the same part of the syllabus. */
function inOrder(questions: readonly PoolQuestion[], rng: Rng): PoolQuestion[] {
  const left = questions.map((q) => ({ q, at: q.marks + q.difficulty * 0.4 + rng() * 0.8 })).sort((a, b) => a.at - b.at);
  const out: PoolQuestion[] = [];
  while (left.length > 0) {
    const before = out.at(-1);
    const next = before ? left.findIndex((x) => x.at <= left[0]!.at + 1.5 && mainSection(x.q) !== mainSection(before)) : 0;
    out.push(left.splice(Math.max(0, next), 1)[0]!.q);
  }
  return out;
}

/** `recent`: the questions of the student's last papers, newest paper first. */
export function buildPaper(shape: PaperShape, pool: readonly PoolQuestion[], seed: string, recent: readonly string[] = []): BuiltPaper {
  const rng = seededRng(seed);
  const allowed = pool.filter((q) => allowedOn(q, shape.calculator));
  const age = new Map([...new Set(recent)].map((id, i, all) => [id, (i + 1) / all.length]));
  let best: Draft | null = null;
  for (let i = 0; i < TRIES; i++) {
    const draft = fill(allowed, shape, age, rng);
    if (!best || draft.cost < best.cost) best = draft;
  }
  const { chosen, marks } = best!;
  return { questionIds: inOrder(chosen, rng).map((q) => q.id), marks, short: marks < shape.marks - MARGIN };
}

/** A short paper keeps the real pace: 1.2 minutes a mark when 100 marks take two hours. */
export const minutesFor = (marks: number, full: { marks: number; minutes: number }): number => (Math.abs(marks - full.marks) <= MARGIN ? full.minutes : Math.max(5, Math.round((full.minutes * marks) / full.marks)));

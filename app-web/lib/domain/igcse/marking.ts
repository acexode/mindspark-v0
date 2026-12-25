import { toPublicAnswer, type PaperAnswer, type PaperPart } from "@/lib/content/paper-question-schema";
import { isFinished, type RewriteGoal } from "@/lib/domain/maths-workspace/rewrite-form";
import { compareInequalities, parseInequality } from "./inequality";
import { markNumber } from "./number";
import { bare, listed, readBox, sameLetters } from "./typed";
import { readMaths, type Maths } from "./value";

/**
 * Marks what a student typed against the key, the way an examiner would.
 * right: every mark. nearly: the value is right but not the form or accuracy asked for, which costs the last mark.
 * wrong and blank: no marks from us; the student may still have method marks on their page. unreadable: not marked
 * until it is typed again. own: a drawing or a reason, which only the student can mark.
 */
export type Verdict = "right" | "nearly" | "wrong" | "blank" | "unreadable" | "own";
export interface AnswerMark {
  verdict: Verdict;
  /** Why the last mark went, what to look for, or how to write it. */
  note?: string;
}

const FORMS: Record<string, { goal: RewriteGoal; note: string }> = {
  expanded: { goal: "expand", note: "It is equal to the answer, but not finished: multiply out every bracket and collect like terms." },
  factorised: { goal: "factorise", note: "It is equal to the answer, but not fully factorised." },
  simplified: { goal: "simplify", note: "It is equal to the answer, but it can be simplified further." },
};

/** Equal wherever both have a value, at points off the whole numbers. Positive ones, so that √(x²) is x. */
function equal(a: Maths, b: Maths): boolean {
  const letters = [...new Set([...a.letters, ...b.letters])].sort();
  let used = 0;
  for (let i = 0; i < 24; i++) {
    const at = Object.fromEntries(letters.map((x, j) => [x, 0.137 + ((i * 0.6180339887 + j * 0.4142135623 + i * j * 0.2360679) % 1) * (i % 2 === 0 ? 5 : 1.3)]));
    const [p, q] = [a.at(at), b.at(at)];
    if (!Number.isFinite(p) || !Number.isFinite(q)) continue;
    if (Math.abs(p - q) > 1e-7 * Math.max(Math.abs(p), Math.abs(q), 1e-6)) return false;
    used++;
  }
  return used >= 4;
}

function markExpression(answer: Extract<PaperAnswer, { kind: "expression" }>, typed: string): AnswerMark {
  const key = readMaths(answer.value)!;
  const mine = readMaths(sameLetters(bare(typed, answer), key.letters))!;
  if (!equal(key, mine)) {
    const strange = [...mine.letters].filter((x) => !key.letters.has(x));
    return { verdict: "wrong", ...(strange.length > 0 && { note: `There should be no ${strange.join(" or ")} in the answer.` }) };
  }
  const form = FORMS[answer.form];
  return !form || isFinished(mine.json, form.goal, key.json) ? { verdict: "right" } : { verdict: "nearly", note: form.note };
}

function markInequality(answer: Extract<PaperAnswer, { kind: "inequality" }>, typed: string): AnswerMark {
  const key = parseInequality(answer.value);
  // A phone's capital X is the same letter.
  const mine = parseInequality(/[A-Z]/.test(answer.value) ? typed : typed.toLowerCase());
  if (!key || !mine) return { verdict: "wrong" };
  const found = compareInequalities(key, mine);
  if (found === "ends") return { verdict: "wrong", note: "The numbers are right. Check whether each end is included: ≤ includes it, < does not." };
  if (found === "different") return { verdict: "wrong" };
  const oneLetter = key.sides.every((side) => Object.keys(side.letters).length === 1);
  if (oneLetter && key.solved && !mine.solved) return { verdict: "nearly", note: "True, but not finished: leave the letter on its own." };
  return found === "same" ? { verdict: "right" } : { verdict: "nearly", note: "The value is right but rounded. This answer should be exact." };
}

/** Any order: every way of matching what was typed to the key, best first. */
function bestMatch(marks: AnswerMark[][]): AnswerMark[] | null {
  const rank = (row: AnswerMark[]) => row.filter((m) => m.verdict === "right").length;
  let best: AnswerMark[] | null = null;
  const place = (row: number, taken: ReadonlySet<number>, chosen: AnswerMark[]): void => {
    if (row === marks.length) {
      if (!best || rank(chosen) > rank(best)) best = chosen;
      return;
    }
    marks[row]!.forEach((mark, column) => {
      if (!taken.has(column) && mark.verdict !== "wrong") place(row + 1, new Set([...taken, column]), [...chosen, mark]);
    });
  };
  place(0, new Set(), []);
  return best;
}

function markNumbers(answer: Extract<PaperAnswer, { kind: "numbers" }>, typed: readonly string[]): AnswerMark {
  const { values, labels, accuracy, after } = answer;
  const one = (value: string, text: string) => markNumber({ kind: "number", value, accuracy }, bare(text, { after }));
  const filled = labels ? values.map((_, i) => typed[i] ?? "") : typed.filter((t) => t.trim() !== "").flatMap((t) => listed(bare(t, { after })));
  if (filled.length !== values.length || filled.some((t) => t.trim() === "")) return { verdict: "wrong", note: `${values.length} values are needed.` };
  const marks = labels ? values.map((value, i) => one(value, filled[i]!)) : bestMatch(values.map((value) => filled.map((text) => one(value, text))));
  if (!marks || marks.some((m) => m.verdict === "wrong")) {
    const right = marks?.filter((m) => m.verdict !== "wrong").length ?? 0;
    return { verdict: "wrong", ...(right > 0 && { note: `${right} of the ${values.length} ${right === 1 ? "is" : "are"} right.` }) };
  }
  return marks.find((m) => m.verdict === "nearly") ?? { verdict: "right" };
}

/** `typed` has one entry for each answer box. */
export function markAnswer(answer: PaperAnswer, typed: readonly string[]): AnswerMark {
  if (answer.kind === "written") return { verdict: "own" };
  if (typed.every((text) => text.trim() === "")) return { verdict: "blank" };
  if (answer.kind === "choice") return { verdict: typed[0]!.trim() === String(answer.correct) ? "right" : "wrong" };
  const pub = toPublicAnswer(answer);
  for (const text of typed) {
    const read = readBox(pub, text);
    if (read && !read.ok) return { verdict: "unreadable", note: read.hint };
  }
  if (answer.kind === "number") return markNumber(answer, bare(typed[0]!, answer));
  if (answer.kind === "numbers") return markNumbers(answer, typed);
  if (answer.kind === "expression") return markExpression(answer, typed[0]!);
  return markInequality(answer, typed[0]!);
}

/** The marks a part gets from the computer. A right final answer earns the whole part, method and all. */
export function marksFor(part: Pick<PaperPart, "marks">, verdict: Verdict): number {
  if (verdict === "right") return part.marks;
  return verdict === "nearly" ? part.marks - 1 : 0;
}

/**
 * The lines of the working a student may tick for themselves: all of a drawing or reason; for a wrong or missing answer
 * the method, never an accuracy mark and never the last line, which is the answer itself.
 */
export function tickable(part: Pick<PaperPart, "working">, verdict: Verdict): number[] {
  if (verdict === "own") return part.working.map((_, i) => i);
  if (verdict !== "wrong" && verdict !== "blank") return [];
  return part.working.flatMap((step, i) => (step.code !== "A" && i < part.working.length - 1 ? [i] : []));
}

/** Whether the key, typed as it is written, would be marked right: a check on our own content. */
export function keyIsMarkedRight(answer: PaperAnswer): boolean {
  if (answer.kind === "written") return true;
  if (answer.kind === "choice") return markAnswer(answer, [String(answer.correct)]).verdict === "right";
  const typed = answer.kind === "numbers" ? answer.values : [answer.value];
  // The key holds the full value, not the rounded one, so a rounded answer is checked for its value only.
  const rounded = (answer.kind === "number" || answer.kind === "numbers") && answer.accuracy !== "exact";
  const checked = rounded ? { ...answer, accuracy: "exact" as const, form: undefined } : answer;
  return markAnswer(checked, typed).verdict === "right";
}

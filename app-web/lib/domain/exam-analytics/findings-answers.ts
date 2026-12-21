import { finding, inPaperOrder, mainSubject, weightOf, type AnalysisContext } from "./context";
import { rushedIds } from "./findings-time";
import type { Finding } from "./types";

/** Changed answers are worth a finding once there are this many changes. */
export const MIN_CHANGES = 3;
/** Mastery at or above this is "proficient" (lib/domain/mastery). */
export const STRONG_MASTERY = 65;

export interface ChangeTally {
  rightToWrong: string[];
  wrongToRight: string[];
  wrongToWrong: string[];
}

/** Every change of answer, classified by whether the option it left and the one it chose were right. */
export function classifyChanges(ctx: AnalysisContext): ChangeTally {
  const tally: ChangeTally = { rightToWrong: [], wrongToRight: [], wrongToWrong: [] };
  for (const [q, options] of ctx.histories) {
    const key = ctx.input.questions[q]?.correctOptionId;
    if (!key) continue;
    for (let i = 1; i < options.length; i++) {
      const was = options[i - 1] === key;
      const now = options[i] === key;
      if (was && !now) tally.rightToWrong.push(q);
      else if (!was && now) tally.wrongToRight.push(q);
      else if (!was && !now) tally.wrongToWrong.push(q);
    }
  }
  return tally;
}

export function changesFinding(ctx: AnalysisContext): Finding | null {
  const t = classifyChanges(ctx);
  const changes = t.rightToWrong.length + t.wrongToRight.length + t.wrongToWrong.length;
  if (changes < MIN_CHANGES || t.rightToWrong.length === t.wrongToRight.length) return null;
  const lost = t.rightToWrong.reduce((s, q) => s + weightOf(ctx, q), 0);
  const won = t.wrongToRight.reduce((s, q) => s + weightOf(ctx, q), 0);
  const harmful = t.rightToWrong.length > t.wrongToRight.length;
  const ids = inPaperOrder(ctx, harmful ? t.rightToWrong : t.wrongToRight);
  return finding({
    kind: "changes",
    tone: harmful ? "fix" : "keep",
    marksAtStake: Math.abs(lost - won),
    questionIds: ids,
    subjectId: mainSubject(ctx, ids),
    facts: { changes, rightToWrong: t.rightToWrong.length, wrongToRight: t.wrongToRight.length, wrongToWrong: t.wrongToWrong.length },
    reason: `You changed ${changes} answer${changes === 1 ? "" : "s"}: ${t.rightToWrong.length} from right to wrong, ${t.wrongToRight.length} from wrong to right and ${t.wrongToWrong.length} from one wrong option to another.`,
  });
}

const masteryOf = (ctx: AnalysisContext, q: string) => ctx.input.questions[q]?.mastery;

/** Blank questions in subtopics the student already handles well: marks they very likely had. */
export function skippedStrengthsFinding(ctx: AnalysisContext): Finding | null {
  const ids = ctx.order.filter((q) => !ctx.input.answers[q] && (masteryOf(ctx, q) ?? 0) >= STRONG_MASTERY);
  if (ids.length === 0) return null;
  const stake = ids.reduce((s, q) => s + weightOf(ctx, q) * ((masteryOf(ctx, q) ?? 0) / 100), 0);
  return finding({
    kind: "skipped-strengths",
    tone: "fix",
    marksAtStake: stake,
    questionIds: ids,
    subjectId: mainSubject(ctx, ids),
    facts: { count: ids.length },
    reason: `${ids.length} question${ids.length === 1 ? " was" : "s were"} left blank in topics where your mastery is ${STRONG_MASTERY}% or more, so you would most likely have got ${ids.length === 1 ? "it" : "them"} right.`,
  });
}

/** Every other blank. A guess costs nothing, so each blank gives away a one-in-four chance. */
export function blanksFinding(ctx: AnalysisContext): Finding | null {
  const ids = ctx.order.filter((q) => !ctx.input.answers[q] && (masteryOf(ctx, q) ?? 0) < STRONG_MASTERY);
  if (ids.length === 0) return null;
  const stake = ids.reduce((s, q) => s + weightOf(ctx, q) / (ctx.input.questions[q]?.optionCount ?? 4), 0);
  const timedOut = Date.parse(ctx.input.submittedAt) >= Date.parse(ctx.input.deadline);
  return finding({
    kind: "blanks",
    tone: "fix",
    marksAtStake: stake,
    questionIds: ids,
    subjectId: mainSubject(ctx, ids),
    facts: { count: ids.length, timedOut: timedOut ? 1 : 0 },
    reason: `${ids.length} question${ids.length === 1 ? " was" : "s were"} left blank${timedOut ? " when time ran out" : ""}. Nothing is taken off for a wrong answer, so a guess on each is worth about one mark in four.`,
  });
}

/** Wrong answers in strong topics that were also rushed or changed: the student knew this and slipped. */
export function avoidableFinding(ctx: AnalysisContext): Finding | null {
  if (!ctx.hasEvents) return null;
  const rushed = rushedIds(ctx);
  const ids = ctx.order.filter(
    (q) => ctx.input.answers[q] && !ctx.input.marks[q] && (masteryOf(ctx, q) ?? 0) >= STRONG_MASTERY && (rushed.has(q) || (ctx.histories.get(q)?.length ?? 0) > 1),
  );
  if (ids.length === 0) return null;
  const stake = ids.reduce((s, q) => s + weightOf(ctx, q) * ((masteryOf(ctx, q) ?? 0) / 100), 0);
  const changed = ids.filter((q) => (ctx.histories.get(q)?.length ?? 0) > 1).length;
  return finding({
    kind: "avoidable",
    tone: "fix",
    marksAtStake: stake,
    questionIds: ids,
    subjectId: mainSubject(ctx, ids),
    facts: { count: ids.length, rushed: ids.length - changed, changed },
    reason: `${ids.length} wrong answer${ids.length === 1 ? " was" : "s were"} in topics where your mastery is ${STRONG_MASTERY}% or more, and ${ids.length === 1 ? "it was" : "each was"} either rushed or changed at the last moment.`,
  });
}

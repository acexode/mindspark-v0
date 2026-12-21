import type { CoachAnalysis, Finding, TimePlan } from "./types";

/**
 * The coach's words. Deterministic templates over the numbers the analysis worked out, so the same paper always
 * reads the same and every figure in the text is one the ranking used.
 */

export interface DrillSuggestion {
  subjectId: string;
  count: number;
  seconds: number;
}

export interface FindingCopy {
  title: string;
  body: string;
  action: string;
  /** Short phrase for the headline: "your quickest win is <win>". */
  win: string;
  drill?: DrillSuggestion;
}

export interface Unit {
  one: string;
  many: string;
}

export const DRILL_SIZE = 10;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function formatMarks(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function paceFor(plan: TimePlan | null, subjectId: string | undefined): number | null {
  if (!plan) return null;
  const row = plan.rows.find((r) => r.subjectId === subjectId) ?? (plan.rows.length === 1 ? plan.rows[0] : undefined);
  return row ? row.secondsPerQuestion : null;
}

/** Rounded to 5 seconds: "45 seconds", not "47 seconds". */
const round5 = (s: number) => Math.max(5, Math.round(s / 5) * 5);

export function copyFor(f: Finding, names: Record<string, string>, plan: TimePlan | null): FindingCopy {
  const subject = f.subjectId ? names[f.subjectId] : undefined;
  const pace = paceFor(plan, f.subjectId);
  const drill = f.subjectId && pace ? { subjectId: f.subjectId, count: DRILL_SIZE, seconds: round5(pace) } : undefined;
  const x = f.facts;
  switch (f.kind) {
    case "rushed":
      return {
        title: `${plural(x.count, "wrong answer")} came too fast`,
        body: `${x.count === 1 ? "It was" : "Each was"} answered in under ${x.underSeconds} seconds, when you usually take about ${x.medianSeconds}${subject ? ` in ${subject}` : ""}. Speed is good; these were quicker than you can read the question properly.`,
        action: drill ? `Practise ${DRILL_SIZE} timed ${subject} questions at ${drill.seconds} seconds each, and use the time on every one.` : "Before you choose, read the last line of the question again. It is where the trap usually is.",
        win: "slowing down on your quickest answers",
        drill,
      };
    case "changes":
      return f.tone === "fix"
        ? {
            title: "Your changed answers cost more than they saved",
            body: `You changed ${plural(x.changes, "answer")}; ${x.rightToWrong} of those changes made ${x.rightToWrong === 1 ? "it" : "them"} wrong and ${x.wrongToRight} made ${x.wrongToRight === 1 ? "it" : "them"} right.`,
            action: "Change an answer only when you can name the fact that proves your first choice wrong. A feeling is not enough.",
            win: "trusting your first answer",
          }
        : {
            title: "Your second looks earned marks",
            body: `You changed ${plural(x.changes, "answer")}; ${x.wrongToRight} of those changes made ${x.wrongToRight === 1 ? "it" : "them"} right and ${x.rightToWrong === 0 ? "none made one wrong" : `only ${x.rightToWrong} made ${x.rightToWrong === 1 ? "one" : "them"} wrong`}.`,
            action: "Keep flagging the questions you doubt and coming back to them at the end.",
            win: "checking flagged questions, as you already do",
          };
    case "fatigue":
      return {
        title: `Your accuracy dropped in the last ${x.quarterMinutes} minutes`,
        body: `You got ${x.lastPercent}% right in the last quarter of your time, against ${x.firstPercent}% in the first, even allowing for which subject you were on.`,
        action: "Sit your next full mock in one go, and take a slow breath and a short stretch each time you finish a subject.",
        win: "keeping your focus to the end",
      };
    case "sinks":
      return {
        title: `${plural(x.count, "question")} held you up`,
        body: `${x.count === 1 ? "It" : "Between them they"} took ${plural(x.extraMinutes, "minute")} more than your usual pace, the longest ${Math.round(x.longestSeconds / 60) || 1} min${x.stillWrong > 0 ? `, and ${x.stillWrong} still ended wrong` : ""}.`,
        action: pace ? `When a question passes ${round5(pace * 2)} seconds, choose your best guess, flag it and move on. Come back if time allows.` : "When a question has taken twice your usual time, choose your best guess, flag it and move on.",
        win: "moving on from questions that hold you up",
        drill,
      };
    case "skipped-strengths":
      return {
        title: `${plural(x.count, "blank")} in topics you know`,
        body: `${x.count === 1 ? "This question was" : "These questions were"} in topics where your mastery is already proficient, so ${x.count === 1 ? "it was" : "they were"} likely marks.`,
        action: "Go through each subject once answering everything you are sure of, then return to the hard ones.",
        win: "answering your strong topics first",
      };
    case "blanks":
      return {
        title: x.timedOut ? `Time ran out with ${plural(x.count, "blank")}` : `${plural(x.count, "question")} left blank`,
        body: "Nothing is taken off for a wrong answer, so every blank gives away about one chance in four.",
        action: "With two minutes left, stop and give every blank your best guess.",
        win: "never leaving a blank",
      };
    case "avoidable":
      return {
        title: `${plural(x.count, "slip")} in topics you know well`,
        body: `${x.count === 1 ? "This was" : "These were"} in topics you are proficient in, and ${x.count === 1 ? "it was" : "each was"} ${x.changed > 0 && x.rushed > 0 ? "rushed or changed late" : x.changed > 0 ? "changed late" : "rushed"}.`,
        action: "On a topic you know, read every option before choosing, even when the first one looks right.",
        win: "taking care on topics you already know",
        drill,
      };
  }
}

export interface Headline {
  /** The sentence under the score. */
  line: string;
  /** Total marks at stake across the findings to fix (they can overlap, so it is "up to"). */
  atStake: number;
}

export function headline(
  a: CoachAnalysis,
  score: { value: number; target: number | null; targetLabel: string },
  names: Record<string, string>,
  unit: Unit,
): Headline {
  const gap = score.target === null ? null : score.target - score.value;
  const target = gap === null ? "" : gap > 0 ? `${formatMarks(gap)} ${gap === 1 ? unit.one : unit.many} short of ${score.targetLabel}. ` : `That meets ${score.targetLabel}. `;
  const fixes = a.findings.filter((f) => f.tone === "fix");
  const atStake = Math.round(fixes.reduce((s, f) => s + f.marksAtStake, 0) * 10) / 10;
  if (!a.hasEvents) return { line: `${target}Coaching on how you used your time starts from your next paper.`, atStake };
  if (fixes.length === 0) return { line: `${target}Nothing in how you used your time cost you marks. The gains from here are in the topics themselves.`, atStake };
  const top = copyFor(fixes[0], names, a.plan);
  return { line: `${target}Your quickest win is ${top.win}: about ${formatMarks(fixes[0].marksAtStake)} ${unit.many} on this paper.`, atStake };
}

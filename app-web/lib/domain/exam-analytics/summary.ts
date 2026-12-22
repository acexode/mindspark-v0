import { z } from "zod";
import type { FindingKind } from "./types";

/**
 * The optional AI-written coach summary: one short paragraph from the findings the code already worked out. The
 * model sees only that templated text (never the paper, the questions or any answer key), and the reply is
 * rejected if it mentions a number the findings do not contain, so it cannot invent a figure.
 */

/** Stored with each summary; a summary written by an older prompt is written again. */
export const COACH_SUMMARY_VERSION = "coach-summary-v2";

/** What each kind of finding is about, in words the model can reuse, so it does not call a slow habit "rushing". */
const HABIT: Record<FindingKind, string> = {
  rushed: "answering too fast",
  changes: "changing answers",
  fatigue: "losing accuracy late in the paper",
  sinks: "staying too long on a few questions",
  "skipped-strengths": "leaving blanks in strong topics",
  blanks: "leaving questions blank",
  avoidable: "slips in topics the student knows well",
};

export interface SummaryFacts {
  /** "UTME mock", "WAEC Physics objective paper". */
  paper: string;
  /** The coach's headline sentence. */
  headline: string;
  /** "Score: 212 of 400. Target: 230." */
  score: string;
  /** "Time: 104 of 120 minutes used." or null for an untimed paper. */
  time: string | null;
  findings: ReadonlyArray<{ kind: FindingKind; title: string; body: string; action: string; keep: boolean }>;
  /** The trend reading's sentences, when there are at least two papers. */
  trend: readonly string[];
}

export interface StoredCoachSummary {
  text: string;
  version: string;
  /** Which provider wrote it ("ai", "cloud", "ollama"). */
  source: string;
  writtenAt: string;
}

const WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};
const NUMBER = /\d+(?:\.\d+)?/g;
const WORD = new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b`, "gi");

/** Every number a text mentions, in digits or as a word from two to a hundred ("one" is too common to police). */
export function numbersIn(text: string): number[] {
  const digits = (text.replace(/(\d),(\d{3})/g, "$1$2").match(NUMBER) ?? []).map(Number);
  const words = (text.match(WORD) ?? []).map((w) => WORDS[w.toLowerCase()]);
  return [...digits, ...words];
}

export function factsText(f: SummaryFacts): string {
  return [
    `Paper: ${f.paper}.`,
    f.score,
    f.time ?? "This paper has no timing.",
    `Coach's headline: ${f.headline}`,
    ...f.findings.map((x) => `- A habit to ${x.keep ? "keep" : "fix"} (${HABIT[x.kind]}): ${x.title}. ${x.body} Suggested action: ${x.action}`),
    ...(f.trend.length > 0 ? [`Compared with earlier papers: ${f.trend.join(" ")}`] : []),
  ].join("\n");
}

/** Numbers in the summary that the facts do not contain. Empty means every figure is backed by the findings. */
export function unsupportedNumbers(summary: string, facts: SummaryFacts): number[] {
  const allowed = new Set(numbersIn(factsText(facts)));
  return [...new Set(numbersIn(summary))].filter((n) => !allowed.has(n));
}

export const SUMMARY_MIN = 120;
export const SUMMARY_MAX = 650;

/** The reply's shape, with the number check built in so a bad reply gets the one retry with the reason. */
export function summarySchema(facts: SummaryFacts) {
  return z
    .object({ summary: z.string().trim().min(SUMMARY_MIN).max(SUMMARY_MAX) })
    .superRefine((value, ctx) => {
      const extra = unsupportedNumbers(value.summary, facts);
      if (extra.length > 0) ctx.addIssue({ code: "custom", path: ["summary"], message: `It mentions ${extra.join(", ")}, which is not in the findings. Use only numbers from the findings, or none.` });
      if (facts.trend.length === 0 && /\b(?:show(?:s|ed|ing)?|made|making|some|overall)\b[^.]*\b(?:progress|improvement)\b/i.test(value.summary)) ctx.addIssue({ code: "custom", path: ["summary"], message: "There is no earlier paper to compare with: do not mention progress or improvement." });
      if (/\(/.test(value.summary)) ctx.addIssue({ code: "custom", path: ["summary"], message: "Do not use brackets. Write the habit into the sentence." });
      if (/!/.test(value.summary)) ctx.addIssue({ code: "custom", path: ["summary"], message: "Do not use exclamation marks." });
    });
}

export function summarySystem(): string {
  return [
    "You are an exam coach for a Nigerian secondary school student preparing for the UTME or WAEC/NECO.",
    "Write one short paragraph (3 to 4 sentences, under 90 words) that tells the student, in plain warm English, what this paper says about how they sat it and what to do differently in the next one.",
    "The score and target are already shown beside your paragraph: do not repeat them. Open with the habit that cost the most, in the student's terms (not 'Your last paper shows'). Then, if it matters, the second one. If there is a habit to keep or the comparison with earlier papers shows progress, say so in one short clause. End with one concrete thing to do in the next paper.",
    "Use only the findings given, and name each habit as its label in brackets says, without copying the brackets. A habit to keep never cost anything. Do not add advice, topics or causes that are not in them. Never say one finding caused or led to another, or to the score: words like 'leading to', 'causing' and 'which caused' are not allowed. Do not mention questions, subjects or topics that are not named in them.",
    "Every number you write must appear in the findings exactly as given. Do not add, subtract, round or combine numbers. If in doubt, leave the number out.",
    "Speak to the student as 'you'. No exclamation marks, no emoji, no hype words like 'amazing' or 'great job', no headings or lists.",
    'Reply as JSON: {"summary": "<the paragraph>"}.',
  ].join("\n");
}

export function summaryPrompt(facts: SummaryFacts): string {
  return `The coach's findings for this paper:\n\n${factsText(facts)}\n\nWrite the paragraph.`;
}

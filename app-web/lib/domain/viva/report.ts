import { z } from "zod";
import { checkCitation, sectionIdOf } from "./grounding";
import { documentChecks } from "./document-checks";
import type { AnswerFeedback, FixItem, PrepareItem, RubricScore, RubricScores, VivaKind, VivaReport, VivaSession, VivaTurn } from "./types";

/**
 * The report after a session. Scores and comments are the model's (labelled as AI feedback on the page); which
 * answer was strongest and weakest, and what counts as answered, are worked out here by code. Fixes to a document
 * must quote the section they are about, like the questions, or they are dropped; Mindspark's own heading check
 * fills the list when fewer than three survive.
 */
const score = z.coerce.number().min(1).max(4);

export const reportReplySchema = z.object({
  overall: z.string().max(1_200),
  answers: z
    .array(
      z.object({
        q: z.coerce.number().int().min(1).max(60),
        clarity: score,
        accuracy: score,
        depth: score,
        challenge: score,
        comment: z.string().max(600),
        better: z.string().max(600),
      }),
    )
    .max(60),
  prepare: z.array(z.object({ question: z.string().min(8).max(400), sectionId: z.string().max(10).nullable().optional(), why: z.string().max(400) })).max(8),
  fixes: z.array(z.object({ sectionId: z.string().max(10).nullable().optional(), quote: z.string().max(400).nullable().optional(), fix: z.string().min(8).max(600) })).max(8),
});
export type ReportReply = z.infer<typeof reportReplySchema>;

export const RUBRIC: ReadonlyArray<{ key: keyof RubricScores; label: string; hint: string }> = [
  { key: "clarity", label: "Clarity", hint: "Easy to follow and well organised" },
  { key: "accuracy", label: "Accuracy", hint: "Correct, and consistent with your source" },
  { key: "depth", label: "Depth", hint: "Reasons, evidence and examples" },
  { key: "challenge", label: "Handling challenge", hint: "Calm and reasoned when pressed" },
];

export const SCORE_WORDS: Record<RubricScore, string> = { 1: "Needs work", 2: "Getting there", 3: "Good", 4: "Strong" };

const asScore = (n: number): RubricScore => Math.min(4, Math.max(1, Math.round(n))) as RubricScore;
const clip = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

export const answered = (turn: VivaTurn) => Boolean(turn.answer?.trim()) && !turn.passed;

export function totalScore(scores: RubricScores): number {
  return scores.clarity + scores.accuracy + scores.depth + scores.challenge;
}

/** The strongest and weakest answers by total score (earlier wins a tie). The weakest only when there are two or more. */
export function strongestAndWeakest(feedback: readonly AnswerFeedback[]): { strongest: string | null; weakest: string | null } {
  if (feedback.length === 0) return { strongest: null, weakest: null };
  let best = feedback[0];
  let worst = feedback[0];
  for (const f of feedback) {
    if (totalScore(f.scores) > totalScore(best.scores)) best = f;
    if (totalScore(f.scores) < totalScore(worst.scores)) worst = f;
  }
  return { strongest: best.turnId, weakest: feedback.length > 1 && worst.turnId !== best.turnId ? worst.turnId : null };
}

export function buildReport(
  reply: ReportReply,
  session: Pick<VivaSession, "turns" | "sections">,
  kind: VivaKind,
  meta: { source: string; promptVersion: string; createdAt: string },
): VivaReport {
  const answers: AnswerFeedback[] = [];
  const seen = new Set<string>();
  for (const a of reply.answers) {
    const turn = session.turns[a.q - 1];
    if (!turn || !answered(turn) || seen.has(turn.id)) continue;
    seen.add(turn.id);
    answers.push({
      turnId: turn.id,
      scores: { clarity: asScore(a.clarity), accuracy: asScore(a.accuracy), depth: asScore(a.depth), challenge: asScore(a.challenge) },
      comment: clip(a.comment, 400),
      better: clip(a.better, 400),
    });
  }
  const sectionIds = new Set(session.sections.map((s) => s.id));
  const prepare: PrepareItem[] = reply.prepare.slice(0, 5).map((p) => ({
    question: clip(p.question, 300),
    ...(sectionIds.has(sectionIdOf(p.sectionId)) ? { sectionId: sectionIdOf(p.sectionId) } : {}),
    why: clip(p.why, 300),
  }));

  const aboutDocument = kind.source === "document";
  const fixes: FixItem[] = [];
  for (const f of reply.fixes) {
    if (fixes.length >= 3) break;
    if (!aboutDocument) {
      fixes.push({ text: clip(f.fix, 400), by: "model" });
      continue;
    }
    const cite = f.sectionId && f.quote ? checkCitation({ from: "section", sectionId: sectionIdOf(f.sectionId), quote: f.quote }, session.sections) : null;
    if (cite && cite.from === "section") fixes.push({ text: clip(f.fix, 400), sectionId: cite.sectionId, quote: clip(cite.quote, 200), by: "model" });
  }
  if (aboutDocument && fixes.length < 3) {
    for (const check of documentChecks(kind, session.sections)) {
      if (fixes.length >= 3) break;
      fixes.push(check);
    }
  }
  return { ...meta, overall: clip(reply.overall, 800), answers, prepare, fixes, fixesAbout: aboutDocument ? "document" : "answers" };
}

/** Time taken on an answer, in whole seconds, from the server's own clock. */
export function secondsTaken(turn: Pick<VivaTurn, "askedAt" | "answeredAt">): number | null {
  if (!turn.answeredAt) return null;
  return Math.max(0, Math.round((Date.parse(turn.answeredAt) - Date.parse(turn.askedAt)) / 1000));
}

/** The average of each rubric criterion over the scored answers, to one decimal place. */
export function criteriaAverages(feedback: readonly AnswerFeedback[]): Record<keyof RubricScores, number> | null {
  if (feedback.length === 0) return null;
  const avg = (key: keyof RubricScores) => Math.round((feedback.reduce((n, f) => n + f.scores[key], 0) / feedback.length) * 10) / 10;
  return { clarity: avg("clarity"), accuracy: avg("accuracy"), depth: avg("depth"), challenge: avg("challenge") };
}

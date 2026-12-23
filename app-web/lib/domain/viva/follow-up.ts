import { z } from "zod";
import { checkCitation } from "./grounding";
import { examinerOf } from "./plan";
import type { PersonaId, PlannedQuestion, VivaEngine, VivaKind, VivaSession, VivaTurn } from "./types";

/**
 * Follow-ups: after an answer the panel may press on it. Code decides whether a follow-up is allowed at all (the
 * session's cap, one per main question, never after a pass or a one-line answer); the model decides whether one is
 * worth asking and writes it; the quote it gives must be in the student's answer or the source, or it is dropped.
 */
export const followUpReplySchema = z.object({
  /** What the panel made of the answer, decided before the follow-up so that one follows from the other. */
  answerIs: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.enum(["complete", "vague", "off the question", "unsupported", "contradicts the source"])).optional(),
  followUp: z.boolean(),
  examiner: z.string().max(40).optional(),
  quoteFrom: z.enum(["answer", "source"]).optional(),
  quote: z.string().max(400).optional(),
  question: z.string().max(800).optional(),
});
export type FollowUpReply = z.infer<typeof followUpReplySchema>;

/** Fewer words than this is not enough to press on. */
export const MIN_FOLLOW_UP_WORDS = 6;

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export function followUpsUsed(session: Pick<VivaSession, "turns">): number {
  return session.turns.filter((t) => t.kind === "follow-up").length;
}

/** Whether the panel may follow this answer up. The oral English talk can take several, one after another. */
export function mayFollowUp(session: Pick<VivaSession, "turns">, kind: VivaKind, engine: VivaEngine, turn: VivaTurn): boolean {
  if (turn.passed || !turn.answer || wordCount(turn.answer) < MIN_FOLLOW_UP_WORDS) return false;
  if (followUpsUsed(session) >= kind.followUps[engine]) return false;
  return kind.source === "topic" || turn.kind === "main";
}

/** The follow-up the model proposed, if it holds up: an examiner on the panel, a real question, a quote that is there. */
export function acceptFollowUp(reply: FollowUpReply | null, kind: VivaKind, session: Pick<VivaSession, "sections" | "turns">, turn: VivaTurn): PlannedQuestion | null {
  if (!reply?.followUp || reply.answerIs === "complete" || !reply.question || !reply.quote) return null;
  const question = reply.question.replace(/\s+/g, " ").trim().slice(0, 400);
  if (question.length < 8) return null;
  const personaId: PersonaId = examinerOf(reply.examiner, kind) ?? turn.personaId;
  const sectionId = turn.cite.from === "answer" ? undefined : turn.cite.sectionId;
  const cite =
    reply.quoteFrom === "source" && sectionId
      ? checkCitation({ from: "section", sectionId, quote: reply.quote }, session.sections)
      : checkCitation({ from: "answer", turnId: turn.id, quote: reply.quote }, session.sections, session.turns);
  return cite ? { personaId, question, cite, by: "model" } : null;
}

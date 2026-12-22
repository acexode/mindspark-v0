import type { LimitKind } from "./limits";

/** Where a limit was met, so the message can say what still works there. */
export type LimitSurface = "tutor" | "teach-back" | "study-lab" | "theory" | "coach" | "notes" | "drafting" | "workspace" | "challenge" | "viva" | "homework" | "board";

export interface LimitMessage {
  title: string;
  body: string;
}

const ALLOWANCE: Record<LimitSurface, string> = {
  tutor: "today's tutor time",
  // Teach Me Back and sticky notes share the tutor's allowance; each names what the student was using.
  "teach-back": "today's AI feedback",
  notes: "today's AI help",
  "study-lab": "today's Study lab allowance",
  theory: "today's suggested marking",
  coach: "today's written summaries",
  drafting: "today's drafting allowance",
  workspace: "today's tutor time",
  challenge: "today's AI feedback",
  viva: "today's panel time",
  homework: "today's homework help",
  board: "today's notes on drawings",
};

const MEANWHILE: Record<LimitSurface, string> = {
  tutor: "Meanwhile I'll keep giving you hints from the lesson, and practice works as usual.",
  "teach-back": "Meanwhile your explanation was marked with the quick check against the lesson's key points.",
  notes: "Meanwhile the lesson's own notes and the tutor's hints still work.",
  "study-lab": "Meanwhile everything you've already made is here to read and practise.",
  theory: "Meanwhile mark your own answer against the guide: tick each point you made.",
  coach: "Meanwhile the coach's findings below are complete without it.",
  drafting: "Meanwhile the room plan and traverse templates work without it.",
  workspace: "Meanwhile every line is still checked, and the quick hints still work.",
  challenge: "Meanwhile your explanation was read with the quick check against the challenge's key points.",
  viva: "Meanwhile your past sessions and their feedback are here, and the printable list of likely questions works without it.",
  homework: "Meanwhile the lesson's hints, the similar examples, the step checker and practice all still work.",
  board: "Meanwhile the board itself, graphs and construction checks all work as usual, and you can describe your drawing to the tutor.",
};

/**
 * The one kind message a student sees when a limit is met. It never blames the student, says when it comes back,
 * and says what still works. "global" is honest that the limit is Mindspark's, not theirs.
 */
export function limitMessage(kind: LimitKind, surface: LimitSurface): LimitMessage {
  if (kind === "global") {
    return {
      title: "The online model is resting until tomorrow",
      body: `Mindspark has used its online model time for today. It comes back after midnight. ${MEANWHILE[surface]}`,
    };
  }
  return {
    title: `You've used ${ALLOWANCE[surface]}`,
    body: `It comes back tomorrow. ${MEANWHILE[surface]}`,
  };
}

/** One line, for places with room for a sentence only (a stream note, a log-free status). */
export function limitLine(kind: LimitKind, surface: LimitSurface): string {
  const { title, body } = limitMessage(kind, surface);
  return `${title}. ${body}`;
}

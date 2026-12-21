import type { TutorMode } from "@/lib/domain/tutor/fallback";
import type { HelpStrategy } from "./types";

export interface TutorTurnShape {
  alternateExplanation?: boolean;
  mode?: TutorMode;
  skillId?: string;
  /** The turn was about a question the student had answered. */
  onQuestion: boolean;
}

const SKILL_STRATEGY: Record<string, HelpStrategy> = { analogy: "analogy", visualise: "diagram", hint: "hint", socrates: "hint" };

/**
 * What a tutor turn is recorded as in the evidence log: one of the help strategies memory can credit, or the
 * plain mode when it is none of them. Only this label is stored, never the message or the reply.
 */
export function tutorEventMode(turn: TutorTurnShape): HelpStrategy | TutorMode | "skill" {
  if (turn.alternateExplanation) return "alternate";
  if (turn.skillId) return SKILL_STRATEGY[turn.skillId] ?? "skill";
  if (turn.mode === "hint") return "hint";
  if (turn.onQuestion && turn.mode !== "check-my-thinking") return "worked-example";
  return turn.mode ?? "explain";
}

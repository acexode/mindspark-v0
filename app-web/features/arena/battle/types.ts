import type { ArenaMode, Gear } from "@/lib/domain/arena/types";
import type { BattleState, TurnView } from "@/lib/server/arena/play";
import type { PipState } from "../components/pips";

export type LiveTurn = Extract<TurnView, { done: false }>;

/** What the match page knows before the first question is opened. */
export interface BattleSetup {
  matchId: string;
  mode: ArenaMode;
  city: { id: string; name: string };
  subjectName: string;
  topicName?: string;
  mapHref: string;
  total: number;
  ratings?: { you: number; them: number };
  /** The score to beat on a solo run, in words. */
  target?: string;
  /** Already under way (a reload): skip the opening and go straight to the question. */
  underWay: boolean;
  mine: PipState[];
  theirs: PipState[];
  state: BattleState;
  worths: number[];
}

export const GEAR_WORDS: Record<Gear, { name: string; does: string; active: string }> = {
  inverter: { name: "Inverter", does: "Blackout can't cut your light next question", active: "Inverter on: your light is safe" },
  generator: { name: "Generator", does: "Your next right answer gives double light", active: "Generator on: double light if you're right" },
};

/** The names on the two sides of a battle. A solo run has only one. */
export function sides(mode: ArenaMode): { you: string; them?: string } {
  if (mode === "duel") return { you: "You", them: "Blackout" };
  if (mode === "versus") return { you: "Player 1", them: "Player 2" };
  return { you: "You" };
}

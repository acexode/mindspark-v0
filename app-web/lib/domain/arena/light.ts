import type { ArenaMatch, ArenaTurn, Gear } from "./types";

/**
 * Light: what a battle is fought over. A right answer wins blocks of light (one, or two in a storm round) for
 * whoever gave it, and the side with more at the end takes the city. A wrong answer or a blank wins nothing and
 * costs nothing. Two right in a row charges one piece of gear, chosen and used on a later question.
 */

/** Rounds worth double, by position: the middle and the last of eight. */
export const STORM_ROUNDS = [3, 7];
export const STORM_WORTH = 2;
/** Right answers in a row for one charge. */
export const RUN_FOR_CHARGE = 2;
/** Charges that can be held at once. */
export const MAX_CHARGES = 2;
/** How far a one-block lead moves the edge of the light, as a share of the city's width. */
const FRONT_STEP = 1 / 22;

type TurnLight = Pick<ArenaTurn, "correct" | "worth" | "gear" | "closedAt" | "versus">;

export function worthOf(index: number): number {
  return STORM_ROUNDS.includes(index) ? STORM_WORTH : 1;
}

/** The light each side won on one closed question. `botRight` is Blackout's answer in a battle. */
export function turnLight(turn: TurnLight, botRight = false): { you: number; them: number } {
  if (!turn.closedAt) return { you: 0, them: 0 };
  const worth = turn.worth ?? 1;
  if (turn.versus) {
    // Two players: a right answer is worth its light, and the quicker of two right answers earns one block more.
    const { aRight, bRight, first } = turn.versus;
    const race = aRight && bRight;
    return { you: aRight ? worth + (race && first === "a" ? 1 : 0) : 0, them: bRight ? worth + (race && first === "b" ? 1 : 0) : 0 };
  }
  return {
    you: turn.correct ? worth * (turn.gear === "generator" ? 2 : 1) : 0,
    them: botRight && turn.gear !== "inverter" ? worth : 0,
  };
}

/** The light each side has won so far. */
export function lightTally(match: Pick<ArenaMatch, "turns" | "bot">): { you: number; them: number } {
  return match.turns.reduce(
    (sum, turn, i) => {
      const light = turnLight(turn, match.bot?.turns[i]?.correct);
      return { you: sum.you + light.you, them: sum.them + light.them };
    },
    { you: 0, them: 0 },
  );
}

/** Gear charges in hand, and how far the current run is towards the next. */
export function charges(turns: Array<Pick<ArenaTurn, "closedAt" | "correct" | "gear">>): { ready: number; run: number } {
  let ready = 0;
  let run = 0;
  for (const turn of turns) {
    if (turn.gear) ready = Math.max(0, ready - 1);
    if (!turn.closedAt) break;
    run = turn.correct ? run + 1 : 0;
    if (run === RUN_FOR_CHARGE) {
      ready = Math.min(MAX_CHARGES, ready + 1);
      run = 0;
    }
  }
  return { ready, run };
}

/** The gear to put on a turn about to be shown: only if asked for and there is a charge to pay for it. */
export function allowedGear(turns: ArenaTurn[], wanted: Gear | undefined): Gear | undefined {
  return wanted && charges(turns).ready > 0 ? wanted : undefined;
}

/**
 * Where the light ends and the dark begins, 0 (all dark) to 1 (all lit). A battle starts with half the city; a run
 * with nobody against you starts dark and lights up with each right answer.
 */
export function lightFront(you: number, them: number, solo?: { total: number }): number {
  if (solo) return 0.05 + 0.95 * Math.min(1, you / Math.max(1, solo.total));
  return Math.min(0.92, Math.max(0.08, 0.5 + (you - them) * FRONT_STEP));
}

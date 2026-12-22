import { CITIES, type Report } from "@/lib/domain/arena-live/worlds/sky-cities";
import { clamp } from "../../stage/paint";

/**
 * A settled round as a short film, worked out from the clock alone: shields go up, each city fires in turn, then the
 * workshops relight what they can. The scene, the numbers and the caption all read it, so they can never disagree.
 */
export type Act =
  | { kind: "shields"; from: number; until: number }
  | { kind: "beams"; team: number; from: number; until: number }
  | { kind: "mend"; from: number; until: number };

const SHIELDS_MS = 900;
const BEAM_MS = 1_250;
const MEND_MS = 1_300;
/** Within a city's turn: gathering, crossing the sky, holding, and light coming back. */
export const FIRE = { leave: 0.18, land: 0.32, end: 0.84 };

export function actsOf(r: Report): Act[] {
  const acts: Act[] = [{ kind: "shields", from: 0, until: SHIELDS_MS }];
  let at = SHIELDS_MS;
  for (const team of new Set(r.beams.map((b) => b.from))) {
    acts.push({ kind: "beams", team, from: at, until: at + BEAM_MS });
    at += BEAM_MS;
  }
  acts.push({ kind: "mend", from: at, until: at + MEND_MS });
  return acts;
}

export function endOf(acts: Act[]): number {
  return acts.at(-1)?.until ?? 0;
}

export function actAt(acts: Act[], ms: number): Act | null {
  return acts.find((a) => ms >= a.from && ms < a.until) ?? null;
}

/** 0 before an act, 1 after it. */
export function through(act: Act, ms: number): number {
  return clamp((ms - act.from) / (act.until - act.from));
}

/** A city's shine at a moment of the film. */
export function shineAt(r: Report, acts: Act[], team: number, ms: number): number {
  let shine = r.before[team] ?? 0;
  for (const act of acts) {
    const k = through(act, ms);
    if (act.kind === "beams") {
      const hit = clamp((k - FIRE.land) / 0.3);
      const back = clamp((k - FIRE.end + 0.06) / 0.2);
      for (const b of r.beams) {
        if (b.from !== act.team) continue;
        if (b.to === team) shine -= b.took * hit;
        if (b.from === team) shine += b.gave * back;
      }
    } else if (act.kind === "mend") shine += (r.kept[team]! + r.mends[team]! + r.relit[team]!) * clamp(k * 1.4);
  }
  // A city that lost everything but earned some back in the same round never went dark.
  const spared = r.before[team]! > 0 && r.after[team]! > 0;
  return Math.max(spared ? 1 : 0, Math.round(shine));
}

/** One reason a number moved, in a word or two: "Nok −20", "Workshop +14". */
export interface Tally {
  amount: number;
  why: string;
  /** The city that did it, for its colour. */
  by?: number;
}

/** Why a city's number has moved so far in the film. */
export function talliesOf(r: Report, acts: Act[], team: number, ms: number): Tally[] {
  const out: Tally[] = [];
  for (const act of acts) {
    const k = through(act, ms);
    if (act.kind === "beams") {
      const mine = r.beams.filter((b) => b.from === act.team);
      for (const b of mine) if (b.to === team && k > FIRE.land && b.took > 0) out.push({ amount: -b.took, why: CITIES[act.team]!, by: act.team });
      const gave = mine.reduce((sum, b) => sum + b.gave, 0);
      if (act.team === team && k > FIRE.end && gave > 0) out.push({ amount: gave, why: "beam" });
    } else if (act.kind === "mend" && k > 0.25) {
      if (r.kept[team]! > 0) out.push({ amount: r.kept[team]!, why: "shield" });
      if (r.mends[team]! > 0) out.push({ amount: r.mends[team]!, why: "workshop" });
      if (r.relit[team]! > 0) out.push({ amount: r.relit[team]!, why: "lit again" });
    }
  }
  return out;
}

/** The whole round for one city in a sentence, for someone who cannot see the sky. */
export function sayRound(r: Report, team: number): string {
  const parts = r.beams.flatMap((b) => {
    if (b.to === team) return [b.took > 0 ? `${CITIES[b.from]}’s beam took ${b.took}` : `its shield stopped ${CITIES[b.from]}’s beam`];
    if (b.from === team) return [b.gave > 0 ? `its beam at ${CITIES[b.to]} brought back ${b.gave}` : `its beam at ${CITIES[b.to]} got nothing`];
    return [];
  });
  if (r.kept[team]! > 0) parts.push(`the shield kept ${r.kept[team]}`);
  if (r.mends[team]! > 0) parts.push(`the workshop added ${r.mends[team]}`);
  if (r.relit[team]! > 0) parts.push("a right answer lit it again");
  const why = parts.length > 0 ? `: ${parts.join(", ")}` : "";
  return `${CITIES[team]} went from ${r.before[team]} to ${r.after[team]}${why}.`;
}

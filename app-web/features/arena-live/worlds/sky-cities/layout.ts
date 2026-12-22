/**
 * Where everything hangs in the sky. The scene and the standings over it both read this, so a city's name always sits
 * under its city. Places are shares of the free part of the screen; the player's own city is always the near one on
 * the left.
 */
export interface Spot {
  x: number;
  y: number;
  /** Size, against the view's own unit. */
  s: number;
}

export interface Plan {
  sun: Spot;
  /** The player's own city, then the rivals in order. */
  cities: Spot[];
}

export const WIDE: Record<number, Plan> = {
  2: { sun: { x: 0.5, y: 0.36, s: 1.35 }, cities: [{ x: 0.225, y: 0.5, s: 1.1 }, { x: 0.775, y: 0.5, s: 1.06 }] },
  3: { sun: { x: 0.4, y: 0.35, s: 1.1 }, cities: [{ x: 0.17, y: 0.5, s: 1.05 }, { x: 0.598, y: 0.335, s: 0.72 }, { x: 0.84, y: 0.505, s: 0.98 }] },
  4: { sun: { x: 0.5, y: 0.37, s: 1 }, cities: [{ x: 0.163, y: 0.505, s: 1 }, { x: 0.352, y: 0.32, s: 0.68 }, { x: 0.648, y: 0.32, s: 0.68 }, { x: 0.838, y: 0.505, s: 0.97 }] },
};

/** On a phone the cities stand in two rows, small enough to leave each one's number clear. */
export const NARROW: Record<number, Plan> = {
  2: { sun: { x: 0.24, y: 0.2, s: 0.66 }, cities: [{ x: 0.29, y: 0.68, s: 0.62 }, { x: 0.71, y: 0.31, s: 0.62 }] },
  3: { sun: { x: 0.25, y: 0.2, s: 0.6 }, cities: [{ x: 0.24, y: 0.7, s: 0.49 }, { x: 0.73, y: 0.245, s: 0.49 }, { x: 0.76, y: 0.7, s: 0.48 }] },
  4: { sun: { x: 0.5, y: 0.19, s: 0.42 }, cities: [{ x: 0.24, y: 0.7, s: 0.47 }, { x: 0.23, y: 0.24, s: 0.46 }, { x: 0.77, y: 0.24, s: 0.46 }, { x: 0.76, y: 0.7, s: 0.46 }] },
};

/** Below this width over height the sky is laid out for a phone. */
export const NARROW_UNDER = 1.3;

/** One city unit in pixels, for a free space of this size, less the line the near cities' numbers stand on. The stylesheet works out the same thing for the names. */
export function unitOf(w: number, h: number): number {
  return w / h < NARROW_UNDER ? Math.min(h / 420, w / 390) : Math.min((h - 40) / 460, w / 1180);
}

export function planFor(w: number, h: number, teams: number): Plan {
  return (w / h < NARROW_UNDER ? NARROW : WIDE)[teams]!;
}

/** Which place each team takes, seen from one player's side; from nobody's, in order. */
export function placeOf(team: number, myTeam: number, teams: number): number {
  if (myTeam < 0) return team;
  const others = Array.from({ length: teams }, (_, i) => i).filter((t) => t !== myTeam);
  return team === myTeam ? 0 : others.indexOf(team) + 1;
}

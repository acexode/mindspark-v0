import type { LiveRoom, TeamScore } from "./types";

/**
 * The big screen: a room as a whole class may see it on a projector. It has no seat and no side, so it is given no
 * question, no plans, and nothing about how any one person is doing.
 */

/** `myTeam` for someone who is only watching. */
export const NO_TEAM = -1;

export function isWatching(view: { myTeam: number }): boolean {
  return view.myTeam === NO_TEAM;
}

/** A screen not heard from for this long has been switched off. */
export const SCREEN_GONE_MS = 40_000;

export function hasScreen(room: Pick<LiveRoom, "screenAt">, now: number): boolean {
  return room.screenAt !== undefined && now - room.screenAt < SCREEN_GONE_MS;
}

/** The screen is still up. Only its coming on wakes the other screens. */
export function screenUp(room: LiveRoom, now: number): LiveRoom {
  return { ...room, screenAt: now, version: hasScreen(room, now) ? room.version : room.version + 1 };
}

export function screenDown(room: LiveRoom): LiveRoom {
  return room.screenAt === undefined ? room : { ...room, screenAt: undefined, version: room.version + 1 };
}

/** Only the person whose room it is may put it on a screen. */
export function ownsRoom(room: LiveRoom, profileId: string): boolean {
  return room.players.some((p) => p.id === room.hostId && p.profileId === profileId && !p.left);
}

export interface Lead {
  /** Teams in front: one, or several when level. */
  front: number[];
  /** How far ahead of the next team; 0 when level. */
  by: number;
  /** Nobody is in front yet. */
  even: boolean;
}

export function leadOf(scores: readonly TeamScore[]): Lead {
  const best = Math.max(...scores.map((s) => s.score));
  const front = scores.flatMap((s, i) => (s.score === best ? [i] : []));
  const next = Math.max(...scores.filter((s) => s.score !== best).map((s) => s.score));
  return { front, by: front.length === 1 ? best - next : 0, even: front.length === scores.length };
}

import { AWAY_MS, FEED_KEPT, type LiveEvent, type LivePlayer, type LiveRoom } from "./types";

/** Small helpers the engine and every world share. */

export function emit(room: LiveRoom, event: Omit<LiveEvent, "n">): void {
  room.eventCount += 1;
  room.feed = [...room.feed, { ...event, n: room.eventCount }].slice(-FEED_KEPT);
}

export function isAway(p: LivePlayer, now: number): boolean {
  return p.bot === undefined && now - p.seenAt > AWAY_MS;
}

/** Who is still in the game: computers, and people we have heard from lately. */
export function present(room: LiveRoom, now: number): LivePlayer[] {
  return room.players.filter((p) => !p.left && !isAway(p, now));
}

/** A team's members who are playing. Someone who has answered counts even if their connection has dropped since. */
export function crew(room: LiveRoom, team: number, now: number): LivePlayer[] {
  return room.players.filter((p) => p.team === team && !p.left && (!isAway(p, now) || p.answer !== undefined));
}

/**
 * What one person's right answer is worth so that a team of two and a team of ten are level: the average team's
 * members over this team's. 1 when the teams are even.
 */
export function evenHand(room: LiveRoom, team: number, now: number): number {
  const sizes = teamsOf(room).map((t) => crew(room, t, now).length).filter((n) => n > 0);
  const mine = Math.max(1, crew(room, team, now).length);
  if (sizes.length === 0) return 1;
  return sizes.reduce((a, b) => a + b, 0) / sizes.length / mine;
}

export function teamsOf(room: Pick<LiveRoom, "teamCount">): number[] {
  return Array.from({ length: room.teamCount }, (_, i) => i);
}

/** "Swift Agama" for feed lines. */
export function nameOf(room: LiveRoom, id: string): string {
  return room.players.find((p) => p.id === id)?.name ?? "Someone";
}

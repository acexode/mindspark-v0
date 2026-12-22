import { isAway } from "./room";
import type { LiveEvent, LiveRoom, RoundState, TeamScore, WorldId } from "./types";
import { hasScreen } from "./screen";
import { rulesOf } from "./worlds";

/** One room as one player's browser may see it: no keys, no profile ids, and no other team's plans. */
export interface PlayerView {
  id: string;
  name: string;
  team: number;
  computer: boolean;
  host: boolean;
  away: boolean;
  right: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  stat: number;
  /** Rounds: they have answered this one. */
  in: boolean;
  /** Rounds, once the answer is up. */
  ok?: boolean;
  /** Their plan: teammates see it as it is made, everyone else once the round is settled. */
  choice?: string;
}

export interface RoomView<G = unknown> {
  code: string;
  world: WorldId;
  status: LiveRoom["status"];
  begun: boolean;
  version: number;
  /** The server's clock when this was made, so a browser with the wrong time still counts down right. */
  now: number;
  me: string;
  myTeam: number;
  /** This player may run the room. */
  leading: boolean;
  teamCount: number;
  players: PlayerView[];
  startsAt?: number;
  endsAt?: number;
  round?: RoundState;
  scores: TeamScore[];
  /** Teams in front; more than one when level. Only when the game is over. */
  winners?: number[];
  game: G | null;
  feed: LiveEvent[];
  /** The number of the newest event, so a page opened late does not act out old ones. */
  eventCount: number;
  myChoice?: string;
  /** Sprint: when my next question may be drawn. */
  opensAt?: number;
  games: number;
  /** The room is up on a big screen, so the music is already playing for everyone. */
  screen: boolean;
}

export function winnersOf(scores: TeamScore[]): number[] {
  const best = Math.max(...scores.map((s) => s.score));
  return scores.flatMap((s, i) => (s.score === best ? [i] : []));
}

export function viewFor(room: LiveRoom, playerId: string, leading: boolean, now: number): RoomView {
  const rules = rulesOf(room.world);
  const me = room.players.find((p) => p.id === playerId) ?? null;
  const settled = room.round?.phase === "reveal" || room.status === "over";
  const scores = room.begun ? rules.scores(room) : [];
  return {
    code: room.code,
    world: room.world,
    status: room.status,
    begun: Boolean(room.begun),
    version: room.version,
    now,
    me: playerId,
    myTeam: me?.team ?? 0,
    leading,
    teamCount: room.teamCount,
    players: room.players
      .filter((p) => !p.left || p.given.length > 0)
      .map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        computer: p.bot !== undefined,
        host: p.id === room.hostId,
        away: Boolean(p.left) || isAway(p, now),
        right: p.right,
        wrong: p.wrong,
        streak: p.streak,
        bestStreak: p.bestStreak,
        stat: Math.round(p.stat),
        in: Boolean(p.answer && p.answer.at <= now),
        ok: settled ? p.answer?.ok : undefined,
        choice: (settled && !rules.secretChoices) || (me && p.team === me.team) ? p.choice : undefined,
      })),
    startsAt: room.startsAt,
    endsAt: room.endsAt,
    round: room.round,
    scores,
    winners: room.status === "over" && scores.length > 0 ? winnersOf(scores) : undefined,
    game: room.begun ? (rules.view ? rules.view(room, me) : room.game) : null,
    feed: room.feed,
    eventCount: room.eventCount,
    myChoice: me?.choice,
    opensAt: me?.run?.card === null ? me.run.opensAt : undefined,
    games: room.games,
    screen: hasScreen(room, now),
  };
}

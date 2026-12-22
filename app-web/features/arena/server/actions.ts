"use server";

import { arenaPlayer } from "@/lib/server/arena/access";
import { answerArenaTurn, answerVersusTurn, finishArena, openArenaTurn, type AnswerView, type ArenaError, type TurnView } from "@/lib/server/arena/play";
import { startMatch, type StartRequest, type StartResult } from "@/lib/server/arena/start";
import { GEARS, type Gear, type MatchResult } from "@/lib/domain/arena/types";
import type { VersusPicks } from "@/lib/domain/arena/versus";

/** The Arena's server actions: thin, each checks the player and hands over to lib/server/arena. */

const NO_PLAYER = "Set up your profile first.";
const OPTION = /^[a-h]$/;
const MATCH_ID = /^[0-9a-f-]{36}$/;

export async function startArenaMatch(request: StartRequest): Promise<StartResult> {
  const player = await arenaPlayer();
  if (!player) return { ok: false, message: NO_PLAYER };
  if (!["duel", "versus", "best", "weekly"].includes(request.mode) || typeof request.subjectId !== "string") return { ok: false, message: "That match could not be set up." };
  return startMatch(player.profileId, player.profile, request);
}

export async function openTurn(matchId: string, gear?: Gear): Promise<TurnView | ArenaError> {
  const player = await arenaPlayer();
  if (!player) return { error: NO_PLAYER };
  if (!MATCH_ID.test(matchId)) return { error: "That match has ended." };
  return openArenaTurn(player.profileId, matchId, undefined, gear && GEARS.includes(gear) ? gear : undefined);
}

export async function answerTurn(matchId: string, index: number, optionId: string | null): Promise<AnswerView | ArenaError> {
  const player = await arenaPlayer();
  if (!player) return { error: NO_PLAYER };
  if (!MATCH_ID.test(matchId) || !Number.isInteger(index) || (optionId !== null && !OPTION.test(optionId))) return { error: "That answer could not be taken." };
  return answerArenaTurn(player.profileId, matchId, index, optionId);
}

export async function answerVersus(matchId: string, index: number, picks: VersusPicks): Promise<AnswerView | ArenaError> {
  const player = await arenaPlayer();
  if (!player) return { error: NO_PLAYER };
  const fine = (id: string | null) => id === null || (typeof id === "string" && OPTION.test(id));
  if (!MATCH_ID.test(matchId) || !Number.isInteger(index) || !fine(picks.a) || !fine(picks.b)) return { error: "That answer could not be taken." };
  return answerVersusTurn(player.profileId, matchId, index, { a: picks.a, b: picks.b, first: picks.first === "a" || picks.first === "b" ? picks.first : undefined });
}

export async function finishMatch(matchId: string, left = false): Promise<MatchResult | ArenaError> {
  const player = await arenaPlayer();
  if (!player) return { error: NO_PLAYER };
  if (!MATCH_ID.test(matchId)) return { error: "That match has ended." };
  return finishArena(player.profileId, matchId, left === true);
}

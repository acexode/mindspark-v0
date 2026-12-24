import "server-only";
import { getQuestionById, getSubject } from "@/lib/content/loader";
import { misconceptionNote } from "@/lib/content/misconception-note";
import { act, join, leads, type LiveAction } from "@/lib/domain/arena-live/act";
import { roomCode } from "@/lib/domain/arena-live/names";
import { addWorldGame } from "@/lib/domain/arena-live/records";
import { buildLiveView, buildScreenView, type CardLookup, type LiveView } from "@/lib/domain/arena-live/live-view";
import { ownsRoom } from "@/lib/domain/arena-live/screen";
import { winnersOf } from "@/lib/domain/arena-live/view";
import { rulesOf } from "@/lib/domain/arena-live/worlds";
import { MIN_TEAMS, type LiveRoom, type WorldId } from "@/lib/domain/arena-live/types";
import { readArena } from "@/lib/domain/arena/types";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { applyCourseEvidence } from "@/lib/server/exams/record";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { updateProfile } from "@/lib/server/profile/store";
import { dealCards } from "./cards";
import { changeRoom, getRoom, insertRoom } from "./store";

export type LiveError = { error: string };

export function scopeOf(room: Pick<LiveRoom, "subjectId" | "topicId">): string {
  const subject = getSubject(room.subjectId);
  const topic = subject?.topics.find((t) => t.id === room.topicId);
  return subject ? (topic ? `${subject.name}: ${topic.name}` : `${subject.name}, all topics`) : "Questions";
}

const lookup: CardLookup = (id) => {
  const q = getQuestionById(id);
  if (!q?.options) return null;
  return { id: q.id, stem: q.stem, media: q.media, options: q.options, explanation: q.explanation, note: (optionId, correct) => misconceptionNote(q, optionId, correct) ?? undefined };
};

export function liveView(room: LiveRoom, playerId: string, now = Date.now()): LiveView {
  return buildLiveView(room, playerId, leads(room, playerId, now), scopeOf(room), lookup, now);
}

/** The room for its host's big screen; null for anyone else, so no one can watch a room they do not run. */
export function hostScreen(room: LiveRoom, profileId: string, now = Date.now()): LiveView | null {
  return ownsRoom(room, profileId) ? buildScreenView(room, scopeOf(room), now) : null;
}

export interface NewRoom {
  world: WorldId;
  subjectId: string;
  topicId?: string;
  /** Start against computers without waiting for anyone. */
  solo?: boolean;
}

const shortId = () => crypto.randomUUID().slice(0, 8);

export async function openRoom(profileId: string, profile: StudentProfile, req: NewRoom, now = Date.now()): Promise<{ code: string } | LiveError> {
  const subject = getSubject(req.subjectId);
  if (!subject || subject.level !== profile.educationLevel) return { error: "That subject is not available in the Arena." };
  const seed = crypto.randomUUID();
  const cards = dealCards(req.subjectId, req.topicId, profile.classLevel, seed);
  if (!cards) return { error: "That topic does not have enough questions for a live game yet." };
  const id = shortId();
  let room: LiveRoom = {
    code: "", world: req.world, status: "lobby", hostId: id, level: profile.educationLevel, classLevel: profile.classLevel, subjectId: req.subjectId, topicId: req.topicId,
    teamCount: MIN_TEAMS, players: [], seed, version: 0, createdAt: now, cards, game: null, feed: [], eventCount: 0, games: 0,
  };
  for (let tries = 0; tries < 20; tries++) {
    room.code = roomCode(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
    room = { ...room, players: [] };
    room = join(room, profileId, id, now).room;
    if (req.solo) {
      // Two on the student's side with them, and three against.
      for (const team of [0, 1, 1]) room = act(room, id, { do: "add-bot", team, level: "fair" }, now).room;
      room = act(room, id, { do: "start" }, now).room;
    }
    if (await insertRoom(room)) return { code: room.code };
  }
  return { error: "No room could be opened just now. Try again." };
}

/** Takes a seat in a room (or the one already held). Returns the player's id. */
export async function enterRoom(profileId: string, profile: StudentProfile, code: string): Promise<{ playerId: string } | LiveError> {
  return changeRoom<{ playerId: string } | LiveError>(code, (room, now) => {
    const problem = entryProblem(room, profile);
    if (!room || problem) return { result: { error: problem! } };
    const out = join(room, profileId, shortId(), now);
    return out.playerId ? { result: { playerId: out.playerId }, write: out.room } : { result: { error: out.error! } };
  });
}

/** A room from outside, for someone deciding whether to join. Takes no seat, and says so when there is none to take. */
export async function roomFront(profileId: string, profile: StudentProfile, code: string, now = Date.now()): Promise<{ code: string; world: WorldId; scope: string; players: number; started: boolean } | LiveError> {
  const room = await getRoom(code);
  const problem = entryProblem(room, profile);
  if (!room || problem) return { error: problem! };
  const seat = join(room, profileId, "front", now);
  if (!seat.playerId) return { error: seat.error! };
  return { code, world: room.world, scope: scopeOf(room), players: room.players.filter((p) => !p.left).length, started: room.status === "running" };
}

function entryProblem(room: LiveRoom | null, profile: StudentProfile): string | null {
  if (!room) return "There is no room with that code. Check it with the host.";
  return room.level === profile.educationLevel ? null : `This room is for ${room.level === "secondary" ? "secondary school" : "university"} students.`;
}

export async function seatOf(profileId: string, code: string): Promise<{ room: LiveRoom; playerId: string } | null> {
  const room = await getRoom(code);
  const seat = room?.players.find((p) => p.profileId === profileId && !p.left);
  return room && seat ? { room, playerId: seat.id } : null;
}

/** One action from one player, then their own view of the room. An answer also counts as practice, once per question. */
export async function playRoom(profileId: string, code: string, action: LiveAction): Promise<LiveView | LiveError> {
  const out = await changeRoom<{ view: LiveView; answered?: ReturnType<typeof act>["answered"] } | LiveError>(code, (room, now) => {
    const seat = room?.players.find((p) => p.profileId === profileId && !p.left);
    if (!room || !seat) return { result: { error: "That room has closed." } };
    const done = act(room, seat.id, action, now);
    if (done.error) return { result: { error: done.error } };
    let next = done.room;
    if (action.do === "again") {
      const seed = crypto.randomUUID();
      next = { ...next, seed, cards: dealCards(next.subjectId, next.topicId, next.classLevel, seed) ?? next.cards };
    }
    return { result: { view: liveView(next, seat.id, now), answered: done.answered }, write: next === room ? undefined : next };
  });
  if ("error" in out) return out;
  if (out.answered?.first) await recordAnswer(profileId, out.answered);
  return out.view;
}

async function recordAnswer(profileId: string, answered: { cardId: string; optionId: string; ok: boolean }): Promise<void> {
  const question = getQuestionById(answered.cardId);
  if (!question) return;
  const events: EvidenceEvent[] = [];
  await updateProfile((p) => applyCourseEvidence(p, question, answered.ok, localDate(new Date()), { src: "arena", opt: answered.optionId, into: events }));
  await logEvidence(profileId, events);
  await recordMisconceptions(profileId, events);
}

/** Adds a finished game to the player's own record, once. */
export async function collect(profileId: string, code: string): Promise<{ ok: boolean }> {
  const mine = await changeRoom(code, (room) => {
    const at = room?.players.findIndex((p) => p.profileId === profileId) ?? -1;
    const me = room?.players[at];
    if (!room || !me || room.status !== "over" || !room.begun || me.collected || me.given.length === 0) return { result: null };
    const next = structuredClone(room);
    next.players[at]!.collected = true;
    const won = winnersOf(rulesOf(room.world).scores(room)).includes(me.team);
    return { result: { world: room.world, won, stat: Math.round(me.stat) }, write: { ...next, version: next.version + 1 } };
  });
  if (!mine) return { ok: false };
  const at = new Date().toISOString();
  await updateProfile((p) => ({ ...p, arena: addWorldGame(readArena(p.arena), { ...mine, at }) }));
  return { ok: true };
}

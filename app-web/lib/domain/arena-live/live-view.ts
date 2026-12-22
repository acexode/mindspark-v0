import type { MisconceptionNote } from "@/lib/content/misconception-note";
import type { InlineMedia } from "@/lib/content/schema";
import { NO_TEAM } from "./screen";
import type { LiveRoom } from "./types";
import { viewFor, type RoomView } from "./view";

/** The room as one player sees it, with their own question written out. The words come from whoever holds the bank. */
export interface PublicQuestion {
  id: string;
  stem: string;
  media?: InlineMedia;
  /** In the order to show them. */
  options: Array<{ id: string; text: string }>;
}

export type CardLookup = (id: string) => (PublicQuestion & { explanation: string; note?: (optionId: string, correct: boolean) => MisconceptionNote | undefined }) | null;

export interface MyCard {
  /** Which card this is: a sprint's running number, or the round. Sent back with the answer. */
  n: number;
  question: PublicQuestion;
  difficulty: number;
  /** Rounds: how long the clock waits for reading, then how long there is to answer. */
  graceMs: number;
  limitMs: number;
}

export interface MyReveal {
  n: number;
  correct: boolean;
  optionId?: string;
  correctOptionId: string;
  explanation: string;
  misconception?: MisconceptionNote;
}

/** Everything one screen needs, sent whole every time something changes. */
export interface LiveView extends RoomView {
  scope: string;
  card?: MyCard;
  reveal?: MyReveal;
  /** After the game: the questions this player missed, with their answers. */
  missed?: Array<{ question: PublicQuestion; reveal: MyReveal }>;
}

const REVIEWED = 12;

function publicCard(room: LiveRoom, lookup: CardLookup, index: number): PublicQuestion | null {
  const card = room.cards[index];
  const q = card ? lookup(card.id) : null;
  if (!card || !q) return null;
  const text = new Map(q.options.map((o) => [o.id, o.text]));
  return { id: q.id, stem: q.stem, media: q.media, options: card.order.map((id) => ({ id, text: text.get(id) ?? "" })) };
}

function reveal(room: LiveRoom, lookup: CardLookup, index: number, n: number, optionId: string | undefined): MyReveal | undefined {
  const card = room.cards[index];
  const q = card ? lookup(card.id) : null;
  if (!card || !q) return undefined;
  const correct = optionId === card.key;
  return { n, correct, optionId, correctOptionId: card.key, explanation: q.explanation, misconception: optionId ? q.note?.(optionId, correct) : undefined };
}

export function buildLiveView(room: LiveRoom, playerId: string, leading: boolean, scope: string, lookup: CardLookup, now: number): LiveView {
  const view: LiveView = { ...viewFor(room, playerId, leading, now), scope };
  const me = room.players.find((p) => p.id === playerId);
  if (!me || !room.begun) return view;
  if (room.status === "over") {
    const wrong = me.given.filter((g) => !g.ok).slice(-REVIEWED);
    view.missed = wrong.flatMap((g, i) => {
      const question = publicCard(room, lookup, g.card);
      const shown = reveal(room, lookup, g.card, i, g.optionId);
      return question && shown ? [{ question, reveal: shown }] : [];
    });
    return view;
  }
  const show = (index: number, n: number): MyCard | undefined => {
    const question = publicCard(room, lookup, index);
    const card = room.cards[index];
    return question && card ? { n, question, difficulty: card.difficulty, graceMs: card.graceMs, limitMs: card.limitMs } : undefined;
  };
  if (me.run) {
    const last = me.given.at(-1);
    const index = me.run.card ?? last?.card;
    if (index !== undefined) view.card = show(index, me.run.n);
    if (me.run.card === null && last) view.reveal = reveal(room, lookup, last.card, me.run.n, last.optionId);
  } else if (room.round) {
    const index = room.round.index % room.cards.length;
    view.card = show(index, room.round.index);
    if (room.round.phase === "reveal") view.reveal = reveal(room, lookup, index, room.round.index, me.answer?.optionId);
    else if (me.answer) view.reveal = { n: room.round.index, correct: false, optionId: me.answer.optionId, correctOptionId: "", explanation: "" };
  }
  return view;
}

/** The room for a big screen: the world, the teams and the news, with everything personal left out. */
export function buildScreenView(room: LiveRoom, scope: string, now: number): LiveView {
  const view = viewFor(room, "", false, now);
  return {
    ...view,
    scope,
    myTeam: NO_TEAM,
    players: view.players.map(({ id, name, team, computer, host, away, in: answered }) => ({ id, name, team, computer, host, away, in: answered, right: 0, wrong: 0, streak: 0, bestStreak: 0, stat: 0 })),
    feed: view.feed.filter((e) => e.kind !== "miss"),
  };
}

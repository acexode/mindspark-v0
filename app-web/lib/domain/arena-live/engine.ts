import { seededRng, shuffled } from "@/lib/domain/utme/random";
import { emit, present } from "./room";
import { EMPTY_MS, type LivePlayer, type LiveRoom, type RoomCard, type WorldRules } from "./types";
import { rulesOf } from "./worlds";

/**
 * Time passing in a room. Nothing runs in the background: whoever looks at a room first brings it up to date, and
 * because every step is taken at the moment it was due, it does not matter how late or how often that is.
 */

/** After a right answer the next question follows quickly; after a wrong one there is time to see why. */
export const NEXT_AFTER_RIGHT_MS = 1_100;
export const NEXT_AFTER_WRONG_MS = 8_000;
export const REVEAL_MIN_MS = 3_200;

export function chance(room: LiveRoom, p: LivePlayer, what: string): () => number {
  return seededRng(`${room.seed}:${p.id}:${what}`);
}

/** How likely a computer is to get this card. */
function botRight(p: LivePlayer, card: RoomCard): number {
  return Math.min(0.95, Math.max(0.1, (p.bot ?? 0.5) + (2 - card.difficulty) * 0.13));
}

function botPick(card: RoomCard, ok: boolean, rng: () => number): string {
  const wrong = card.order.filter((o) => o !== card.key);
  return ok ? card.key : wrong[Math.floor(rng() * wrong.length)]!;
}

/** Deals a player their next card in a sprint: unseen first, of the difficulty the world asks for if there is one. */
export function deal(room: LiveRoom, rules: WorldRules, p: LivePlayer, at: number): void {
  const run = (p.run ??= { card: null, n: 0, shownAt: at, opensAt: at, seen: [] });
  const order = shuffled(room.cards.map((_, i) => i), chance(room, p, "order"));
  if (run.seen.length >= room.cards.length) run.seen = run.card === null ? run.seen.slice(-1) : [run.card];
  const fresh = order.filter((i) => !run.seen.includes(i));
  const tier = rules.tier?.(room, p) ?? "any";
  const fits = (i: number) => tier === "any" || (tier === "hard") === (room.cards[i]!.difficulty === 3);
  const card = fresh.find(fits) ?? fresh[0] ?? order[0]!;
  p.run = { ...run, card, n: run.n + 1, shownAt: at, seen: [...run.seen, card] };
  if (p.bot !== undefined) {
    const rng = chance(room, p, `pace:${p.run.n}`);
    const c = room.cards[card]!;
    p.run.dueAt = at + c.graceMs + 3_500 + rng() * 7_500 + c.difficulty * 900;
  }
}

function count(p: LivePlayer, card: number, optionId: string, ok: boolean): void {
  p.given = [...p.given, { card, optionId, ok }];
  p.right += ok ? 1 : 0;
  p.wrong += ok ? 0 : 1;
  p.streak = ok ? p.streak + 1 : 0;
  p.bestStreak = Math.max(p.bestStreak, p.streak);
}

/** A sprint answer. The caller has checked that the card is the one in front of the player. */
export function sprintAnswer(room: LiveRoom, rules: WorldRules, p: LivePlayer, optionId: string, at: number): void {
  const run = p.run!;
  const index = run.card!;
  const card = room.cards[index]!;
  const ok = optionId === card.key;
  count(p, index, optionId, ok);
  p.run = { ...run, card: null, opensAt: at + (ok ? NEXT_AFTER_RIGHT_MS : NEXT_AFTER_WRONG_MS), dueAt: undefined };
  rules.answered?.(room, p, card, ok, at);
  if (rules.done?.(room)) finish(room, at);
}

/** Puts a question in front of everyone. Computers decide at once; what they decided shows only when it lands. */
function openRound(room: LiveRoom, rules: WorldRules, index: number, at: number): void {
  const card = room.cards[index % room.cards.length]!;
  room.round = { index, total: rules.rounds!, phase: "question", from: at, until: at + card.graceMs + card.limitMs };
  for (const p of room.players) {
    p.answer = undefined;
    p.ready = undefined;
    if (p.bot === undefined || p.left) continue;
    const rng = chance(room, p, `round:${index}`);
    const pick = rules.botChoose?.(room, p, rng);
    if (pick !== undefined) p.choice = pick;
    const ok = rng() < botRight(p, card);
    p.answer = { optionId: botPick(card, ok, rng), ok, at: at + card.graceMs + (0.2 + rng() * 0.5) * card.limitMs };
  }
}

function closeRound(room: LiveRoom, rules: WorldRules, at: number): void {
  const round = room.round!;
  const index = round.index % room.cards.length;
  for (const p of room.players) {
    if (p.answer) count(p, index, p.answer.optionId, p.answer.ok);
    else p.streak = 0;
  }
  room.round = { ...round, phase: "reveal", from: at, until: at + (rules.revealMs ?? 9_000) };
  rules.settled?.(room, room.cards[index]!, at);
}

/** Everyone who is here has answered, so there is nothing to wait for. */
export function allIn(room: LiveRoom, now: number): boolean {
  const people = present(room, now).filter((p) => p.bot === undefined);
  return people.length > 0 && people.every((p) => p.answer);
}

export function allReady(room: LiveRoom, now: number): boolean {
  const people = present(room, now).filter((p) => p.bot === undefined);
  return people.length > 0 && people.every((p) => p.ready);
}

export function finish(room: LiveRoom, at: number): void {
  if (room.status === "over") return;
  room.status = "over";
  room.overAt = at;
  emit(room, { at, kind: "over" });
}

function begin(room: LiveRoom, rules: WorldRules, at: number): void {
  room.begun = true;
  room.game = rules.setup(room);
  if (rules.tickEveryMs) room.tickAt = at + rules.tickEveryMs;
  if (rules.pace === "rounds") return openRound(room, rules, 0, at);
  for (const p of room.players) {
    if (p.left) continue;
    if (p.bot !== undefined) p.choice = rules.botChoose?.(room, p, chance(room, p, "first")) ?? p.choice;
    deal(room, rules, p, at);
  }
}

type Step = { at: number; run: () => void };

/** The next thing that is due, if any: exactly one, so everything happens in order. */
function nextStep(room: LiveRoom, rules: WorldRules): Step | null {
  if (!room.begun) return { at: room.startsAt!, run: () => begin(room, rules, room.startsAt!) };
  const steps: Step[] = [];
  if (room.endsAt !== undefined) steps.push({ at: room.endsAt, run: () => finish(room, room.endsAt!) });
  if (rules.tick && room.tickAt !== undefined) {
    const at = room.tickAt;
    steps.push({
      at,
      run: () => {
        room.tickAt = at + rules.tickEveryMs!;
        rules.tick!(room, at);
        if (rules.done?.(room)) finish(room, at);
      },
    });
  }
  const { round } = room;
  if (round) {
    steps.push({
      at: round.until,
      run: () => {
        if (round.phase === "question") return closeRound(room, rules, round.until);
        if (round.index + 1 >= round.total || rules.done?.(room)) return finish(room, round.until);
        rules.opening?.(room, round.until);
        openRound(room, rules, round.index + 1, round.until);
      },
    });
  }
  if (rules.pace === "sprint") {
    for (const p of room.players) {
      if (p.bot === undefined || p.left || !p.run) continue;
      if (p.run.card !== null) {
        const at = p.run.dueAt!;
        const card = room.cards[p.run.card]!;
        const rng = chance(room, p, `answer:${p.run.n}`);
        steps.push({ at, run: () => sprintAnswer(room, rules, p, botPick(card, rng() < botRight(p, card), rng), at) });
      } else {
        const at = p.run.opensAt;
        steps.push({
          at,
          run: () => {
            const pick = rules.botChoose?.(room, p, chance(room, p, `choose:${p.run!.n}`));
            if (pick !== undefined) p.choice = pick;
            deal(room, rules, p, at);
          },
        });
      }
    }
  }
  return steps.length ? steps.reduce((a, b) => (b.at < a.at ? b : a)) : null;
}

/** Brings a room up to `now`. Returns the same object when nothing was due. */
export function advance<G>(input: LiveRoom<G>, now: number): LiveRoom<G> {
  if (input.status !== "running") return input;
  const rules = rulesOf(input.world);
  const people = input.players.filter((p) => p.bot === undefined && !p.left);
  const lastSeen = Math.max(input.startsAt ?? 0, ...people.map((p) => p.seenAt));
  // A room of computers only is a poster: nobody was ever here to leave it.
  const abandoned = people.length > 0 && now - lastSeen > EMPTY_MS;
  const first = nextStep(input as LiveRoom, rules);
  if (!abandoned && (!first || first.at > now)) return input;

  const room = structuredClone(input) as LiveRoom;
  for (let i = 0; i < 5_000 && room.status === "running"; i++) {
    const step = nextStep(room, rules);
    if (!step || step.at > now) break;
    step.run();
  }
  if (abandoned) finish(room, now);
  room.version = input.version + 1;
  return room as LiveRoom<G>;
}

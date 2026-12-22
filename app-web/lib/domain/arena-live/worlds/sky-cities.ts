import { crew, emit, teamsOf } from "../room";
import type { LivePlayer, LiveRoom, WorldRules } from "../types";

/**
 * Sky Cities. In 2160 four great cities orbit one small sun, and it is failing. The city shining brightest when it goes
 * out is given the new one. Everyone holds a post, and a right answer powers it.
 *
 * - A beam takes light from one rival; the city that sent it keeps half.
 * - A shield stops beams, and keeps half of what it stops. It holds a little even when the answer was wrong, so it is
 *   the post for someone who is not sure.
 * - The workshop adds light of its own: less than a beam takes, but nobody can stop it.
 *
 * So beams beat workshops, shields beat beams, and workshops beat shields: the best post depends on the others. Without
 * the shield's two extras (what it keeps, and holding a little when wrong) all-beam wins between crews of one, because a
 * shield only pays when both sides are right.
 */
export const CITIES = ["Eko", "Nok", "Zazzau", "Oyo"] as const;
export const ROUNDS = 8;
export const START = 100;
/** Rounds 3 and 6, counted from nought. */
export const ECLIPSES: readonly number[] = [2, 5];
/** What a whole crew, all right, puts into each post. */
export const POWER = { beam: 40, shield: 40, mend: 28 };
/** How much of a shield stands on a wrong answer. */
export const BRACE = 0.4;
const HALF = 0.5;
/** A dark city comes back with at least this much, whatever post the right answer was at. */
export const RELIT = 12;

/** Where someone works until they choose: the workshop, so a right answer always moves their city. All on shields, nothing would happen. */
export const UNPOSTED = "mend";

export type Post = "shield" | "mend" | `beam:${number}`;

export interface Beam {
  from: number;
  to: number;
  power: number;
  held: number;
  took: number;
  /** What the city that sent it kept. */
  gave: number;
}

/** One round, settled: everything needed to act it out and to say why each number moved. */
export interface Report {
  round: number;
  at: number;
  double: boolean;
  before: number[];
  after: number[];
  shields: number[];
  /** Light each shield kept from the beams it stopped. */
  kept: number[];
  mends: number[];
  /** Light that brought a dark city back, beyond what its posts earned. */
  relit: number[];
  beams: Beam[];
  posts: Array<{ id: string; team: number; post: Post; ok?: boolean }>;
}

export interface SkyGame {
  shine: number[];
  last?: Report;
}

/** Power a city put into each of its posts. */
export interface Orders {
  shield: number;
  mend: number;
  /** By target. */
  beams: number[];
  right: boolean;
}

export function isEclipse(round: number): boolean {
  return ECLIPSES.includes(round);
}

/** What one right answer is worth at each post, for a crew of this size. */
export function worth(crewSize: number, round: number): Record<keyof typeof POWER, number> {
  const k = (isEclipse(round) ? 2 : 1) / Math.max(1, crewSize);
  return { beam: POWER.beam * k, shield: POWER.shield * k, mend: POWER.mend * k };
}

/** Shares a whole number out in proportion, so the parts always add up to it. */
function portion(total: number, parts: number[]): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  let [run, given] = [0, 0];
  return parts.map((p) => {
    run += p;
    const upTo = sum > 0 ? Math.round((total * run) / sum) : 0;
    const mine = upTo - given;
    given = upTo;
    return mine;
  });
}

/** All at once, from where every city stood when the round began. */
export function settle(before: number[], orders: Orders[]): Omit<Report, "round" | "at" | "double" | "posts"> {
  const shields = orders.map((o) => Math.round(o.shield));
  const mends = orders.map((o) => Math.round(o.mend));
  const kept = before.map(() => 0);
  const beams: Beam[] = [];
  before.forEach((shine, to) => {
    const coming = orders.map((o, from) => ({ from, power: from === to ? 0 : Math.round(o.beams[to] ?? 0) })).filter((b) => b.power > 0);
    const power = coming.map((b) => b.power);
    const all = power.reduce((a, b) => a + b, 0);
    const stopped = Math.min(shields[to]!, all);
    const held = portion(stopped, power);
    const took = portion(Math.min(shine, all - stopped), power);
    kept[to] = Math.round(stopped * HALF);
    coming.forEach((b, i) => beams.push({ ...b, to, held: held[i]!, took: took[i]!, gave: Math.round(took[i]! * HALF) }));
  });
  beams.sort((a, b) => a.from - b.from || a.to - b.to);
  const relit = before.map(() => 0);
  const after = before.map((shine, t) => {
    const lost = beams.reduce((sum, b) => sum + (b.to === t ? b.took : 0), 0);
    const won = beams.reduce((sum, b) => sum + (b.from === t ? b.gave : 0), 0);
    const now = shine - lost + won + kept[t]! + mends[t]!;
    if (shine <= 0 && orders[t]!.right && now < RELIT) relit[t] = RELIT - now;
    return now + relit[t]!;
  });
  return { before: [...before], after, shields, kept, mends, relit, beams };
}

export function targetOf(post: string | undefined): number | null {
  const m = /^beam:([0-3])$/.exec(post ?? "");
  return m ? Number(m[1]) : null;
}

function postOf(p: LivePlayer): Post {
  return (p.choice as Post | undefined) ?? UNPOSTED;
}

/** A computer reads the sky the way a person might: watch the leader, answer a beam, leave a good shield alone, cover up when in front or just hit. */
function botPost(room: LiveRoom<SkyGame>, player: LivePlayer, rng: () => number): Post {
  const { shine, last } = room.game;
  const lit = teamsOf(room).filter((t) => t !== player.team && shine[t]! > 0);
  const held = (t: number) => last?.beams.some((b) => b.to === t && b.held > b.took) ?? false;
  const open = lit.filter((t) => !held(t));
  const rivals = open.length > 0 && rng() < 0.7 ? open : lit;
  const front = Math.max(...shine);
  const leading = shine[player.team]! >= front;
  const roll = rng();
  const struck = last?.beams.some((b) => b.to === player.team) ?? false;
  const cover = (leading ? 0.3 : 0.18) + (struck ? 0.3 : 0);
  if (roll < cover) return "shield";
  if (roll < cover + 0.27 || rivals.length === 0) return "mend";
  const pick = rng();
  const brightest = rivals.reduce((a, b) => (shine[b]! > shine[a]! ? b : a));
  const angry = last?.beams.find((b) => b.to === player.team && b.took > 0 && rivals.includes(b.from))?.from;
  // Whoever stood in the workshop with no shield up is the easiest light in the sky.
  const bare = rivals.filter((t) => (last?.mends[t] ?? 0) > 0 && last!.shields[t] === 0).sort((a, b) => shine[b]! - shine[a]!)[0];
  if (pick < 0.3 && bare !== undefined) return `beam:${bare}`;
  if (pick < 0.55) return `beam:${brightest}`;
  if (pick < 0.75 && angry !== undefined) return `beam:${angry}`;
  return `beam:${rivals[Math.floor(rng() * rivals.length)]!}`;
}

/** The scene plays a round out first; the words for the feed wait until it has. */
const PLAYED_MS = 4_000;

/** At most three lines for the feed, the one that matters most last. */
function tell(room: LiveRoom<SkyGame>, r: Report, settledAt: number): void {
  const at = settledAt + PLAYED_MS;
  const hit = r.beams.reduce<Beam | null>((best, b) => (b.took > (best?.took ?? 0) ? b : best), null);
  const wall = r.beams.reduce<Beam | null>((best, b) => (b.held > (best?.held ?? 0) ? b : best), null);
  if (wall && wall.held >= wall.power) emit(room, { at, kind: "held", team: wall.to, target: wall.from, value: wall.held, words: `${CITIES[wall.to]}’s shield held against ${CITIES[wall.from]}` });
  if (hit) emit(room, { at, kind: "hit", team: hit.from, target: hit.to, value: hit.took, words: `${CITIES[hit.from]}’s beam took ${hit.took} from ${CITIES[hit.to]}` });
  if (!hit && !wall) emit(room, { at, kind: "quiet", words: "No beam was lit this round" });
  teamsOf(room).forEach((t) => {
    if (r.before[t]! > 0 && r.after[t]! <= 0) emit(room, { at, kind: "dark", team: t, words: `${CITIES[t]} has gone dark. One right answer brings it back` });
    if (r.before[t]! <= 0 && r.after[t]! > 0) emit(room, { at, kind: "relit", team: t, words: `${CITIES[t]} is lit again` });
  });
}

export const skyCities: WorldRules<SkyGame> = {
  id: "sky-cities",
  pace: "rounds",
  rounds: ROUNDS,
  revealMs: 16_000,
  secretChoices: true,
  setup: (room) => ({ shine: teamsOf(room).map(() => START) }),
  choose(room, player, raw) {
    // Once an answer is in, the post it powers is fixed.
    if (room.round?.phase === "question" && player.answer) return null;
    if (raw === "shield" || raw === "mend") return raw;
    const target = targetOf(raw);
    return target !== null && target !== player.team && target < room.teamCount ? raw : null;
  },
  botChoose: (room, player, rng) => botPost(room, player, rng),

  settled(room, _card, at) {
    const round = room.round!.index;
    const posts: Report["posts"] = [];
    const orders = teamsOf(room).map((team): Orders => {
      const here = crew(room, team, at);
      const each = worth(here.length, round);
      const o: Orders = { shield: 0, mend: 0, beams: teamsOf(room).map(() => 0), right: false };
      for (const p of here) {
        const post = postOf(p);
        const ok = Boolean(p.answer?.ok);
        posts.push({ id: p.id, team, post, ok });
        if (!ok) {
          if (post === "shield" && p.answer) o.shield += each.shield * BRACE;
          continue;
        }
        o.right = true;
        const target = targetOf(post);
        if (target !== null) o.beams[target]! += each.beam;
        else if (post === "mend") o.mend += each.mend;
        else o.shield += each.shield;
        p.stat += target !== null ? each.beam : post === "mend" ? each.mend : each.shield;
      }
      return o;
    });
    const last: Report = { round, at, double: isEclipse(round), ...settle(room.game.shine, orders), posts };
    room.game = { shine: last.after, last };
    emit(room, { at, kind: "settled", value: round });
    tell(room, last, at);
  },
  // A screen for everyone is told where each player stood, not whether they were right.
  view: ({ game }, me) => (me || !game.last ? game : { ...game, last: { ...game.last, posts: game.last.posts.map(({ id, team, post }) => ({ id, team, post })) } }),
  scores: (room) => room.game.shine.map((n) => ({ score: n, label: n > 0 ? String(n) : "Dark" })),
};

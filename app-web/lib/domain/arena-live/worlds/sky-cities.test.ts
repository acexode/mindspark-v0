import { describe, expect, it } from "vitest";
import { seededRng } from "@/lib/domain/utme/random";
import { alive, lobby, must, started } from "@/tests/helpers/live-room";
import { act } from "../act";
import { advance } from "../engine";
import type { LiveRoom } from "../types";
import { viewFor } from "../view";
import { BRACE, isEclipse, POWER, RELIT, ROUNDS, settle, START, worth, type Orders, type SkyGame } from "./sky-cities";

const game = (room: LiveRoom) => room.game as SkyGame;
const orders = (o: Partial<Orders> = {}): Orders => ({ shield: 0, mend: 0, beams: [0, 0, 0, 0], right: true, ...o });

/** Everyone picks a post and answers; returns the room with the round settled. */
function round(input: LiveRoom, now: number, plan: Record<string, [post: string, ok: boolean]>): { room: LiveRoom; now: number } {
  let room = alive(input, now);
  for (const [who, [post, ok]] of Object.entries(plan)) {
    room = must(room, who, { do: "choose", value: post }, now + 100);
    room = must(room, who, { do: "answer", n: room.round!.index, optionId: ok ? "a" : "b" }, now + 4_000);
  }
  const at = now + 5_000;
  room = advance(room, at);
  expect(room.round?.phase).toBe("reveal");
  return { room, now: at };
}
const onward = (room: LiveRoom) => ({ room: advance(alive(room, room.round!.until), room.round!.until), now: room.round!.until });

describe("Sky Cities, one round", () => {
  it("takes light with a beam and keeps half of it", () => {
    const r = settle([100, 100], [orders({ beams: [0, 40] }), orders()]);
    expect(r.after).toEqual([120, 60]);
  });

  it("stops a beam at the shield, which keeps half of what it stopped", () => {
    const r = settle([100, 100], [orders({ beams: [0, 40] }), orders({ shield: 30 })]);
    expect(r.beams[0]).toMatchObject({ held: 30, took: 10, gave: 5 });
    expect(r.after).toEqual([105, 105]);
  });

  it("never takes more than a city had, and shares it between the beams", () => {
    const r = settle([100, 100, 21], [orders({ beams: [0, 0, 40] }), orders({ beams: [0, 0, 40] }), orders({ right: false })]);
    expect(r.beams.map((b) => b.took).reduce((a, b) => a + b)).toBe(21);
    expect(r.after[2]).toBe(0);
  });

  it("brings a dark city back on any right answer, whatever the post", () => {
    expect(settle([100, 0], [orders(), orders({ beams: [0, 0] })]).after[1]).toBe(RELIT);
    expect(settle([100, 0], [orders(), orders({ right: false })]).after[1]).toBe(0);
  });

  it("explains every number: what is said adds up to what changed", () => {
    const rng = seededRng("sums");
    for (let i = 0; i < 300; i++) {
      const any = (max: number) => rng() * max;
      const before = [0, 1, 2, 3].map(() => Math.round(any(160)));
      const r = settle(before, before.map(() => orders({ shield: any(40), mend: any(28), beams: [any(20), any(20), any(20), any(20)] })));
      before.forEach((b, t) => {
        const lost = r.beams.filter((x) => x.to === t).reduce((s, x) => s + x.took, 0);
        const won = r.beams.filter((x) => x.from === t).reduce((s, x) => s + x.gave, 0);
        expect(b - lost + won + r.kept[t]! + r.mends[t]! + r.relit[t]!).toBe(r.after[t]);
        expect(r.after[t]).toBeGreaterThanOrEqual(0);
      });
    }
  });
});

describe("Sky Cities, a room", () => {
  it("powers the post each player chose, and only on a right answer", () => {
    const begun = started(lobby("sky-cities", 4)); // p0 and p2 are Eko, p1 and p3 are Nok
    const { room } = round(begun.room, begun.now, { p0: ["beam:1", true], p2: ["mend", false], p1: ["mend", true], p3: ["shield", false] });
    const { last, shine } = game(room);
    const each = worth(2, 0);
    const hold = Math.round(each.shield * BRACE);
    expect(last!.beams).toEqual([{ from: 0, to: 1, power: each.beam, held: hold, took: each.beam - hold, gave: (each.beam - hold) / 2 }]);
    expect(shine[1]).toBe(START - (each.beam - hold) + hold / 2 + each.mend);
    expect(room.players[0]!.stat).toBe(each.beam);
    expect(room.players[2]!.stat).toBe(0);
  });

  it("is level between a crew of one and a crew of three who are all right", () => {
    let room = lobby("sky-cities", 4);
    for (const p of ["p1", "p2", "p3"]) room = must(room, "p0", { do: "team", team: 1, player: p }, room.createdAt);
    const begun = started(room);
    const out = round(begun.room, begun.now, { p0: ["mend", true], p1: ["mend", true], p2: ["mend", true], p3: ["mend", true] });
    expect(game(out.room).shine).toEqual([START + POWER.mend, START + POWER.mend]);
  });

  it("counts the third and sixth rounds double", () => {
    let { room, now } = started(lobby("sky-cities", 2));
    const gains: number[] = [];
    for (let i = 0; i < ROUNDS; i++) {
      const before = game(room).shine[0]!;
      ({ room, now } = round(room, now, { p0: ["mend", true], p1: ["shield", true] }));
      gains.push(game(room).shine[0]! - before);
      ({ room, now } = onward(room));
    }
    expect(gains).toEqual(gains.map((_, i) => POWER.mend * (isEclipse(i) ? 2 : 1)));
    expect(room.status).toBe("over");
  });

  it("refuses a beam at home or at a city that is not there, and fixes the post once an answer is in", () => {
    const { room, now } = started(lobby("sky-cities", 2));
    for (const value of ["beam:0", "beam:2", "beam:x", "laser"]) expect(act(room, "p0", { do: "choose", value }, now).error).toBeTruthy();
    const answered = must(room, "p0", { do: "answer", n: 0, optionId: "a" }, now + 4_000);
    expect(act(answered, "p0", { do: "choose", value: "mend" }, now + 4_100).error).toBeTruthy();
  });

  it("moves the score for people who never choose a post", () => {
    const { room, now } = started(lobby("sky-cities", 2));
    let r = must(room, "p0", { do: "answer", n: 0, optionId: "a" }, now + 4_000);
    r = advance(must(r, "p1", { do: "answer", n: 0, optionId: "b" }, now + 4_100), now + 5_000);
    expect(game(r).shine[0]).toBeGreaterThan(game(r).shine[1]!);
  });

  it("shows a plan to the crew at once and to rivals never; they learn what was done, not what is next", () => {
    const begun = started(lobby("sky-cities", 4));
    const { room, now } = round(begun.room, begun.now, { p0: ["beam:1", true], p2: ["mend", true], p1: ["mend", true], p3: ["mend", true] });
    const after = must(room, "p0", { do: "choose", value: "shield" }, now + 500);
    const seen = (who: string) => viewFor(after, who, false, now + 600).players.find((p) => p.id === "p0")!.choice;
    expect(seen("p2")).toBe("shield");
    expect(seen("p1")).toBeUndefined();
    expect(game(after).last!.posts.find((p) => p.id === "p0")!.post).toBe("beam:1");
  });
});

describe("Sky Cities, balance", () => {
  /** How often the first of two crews wins when each keeps to one post all game. */
  function winsFor(mine: "beam" | "shield" | "mend", theirs: "beam" | "shield" | "mend", crewSize: number): number {
    let wins = 0;
    for (let g = 0; g < 300; g++) {
      const rng = seededRng(`${mine}${theirs}${crewSize}${g}`);
      let shine = [START, START];
      for (let k = 0; k < ROUNDS; k++) {
        const each = worth(crewSize, k);
        const crew = [mine, theirs].map((post, t) => {
          const o = orders({ beams: [0, 0], right: false });
          for (let i = 0; i < crewSize; i++) {
            const ok = rng() < 0.64;
            if (ok) o.right = true;
            if (post === "shield") o.shield += each.shield * (ok ? 1 : BRACE);
            else if (ok && post === "mend") o.mend += each.mend;
            else if (ok) o.beams[1 - t]! += each.beam;
          }
          return o;
        });
        shine = settle(shine, crew).after;
      }
      wins += shine[0]! > shine[1]! ? 1 : shine[0] === shine[1] ? 0.5 : 0;
    }
    return wins / 300;
  }

  it.each([1, 4, 10])("gives every single post one that beats it, in crews of %i", (size) => {
    expect(winsFor("beam", "mend", size)).toBeGreaterThan(0.55);
    expect(winsFor("shield", "beam", size)).toBeGreaterThan(0.55);
    expect(winsFor("mend", "shield", size)).toBeGreaterThan(0.55);
  });
});

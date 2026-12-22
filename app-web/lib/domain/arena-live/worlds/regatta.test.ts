import { describe, expect, it } from "vitest";
import { alive, lobby, must, started } from "@/tests/helpers/live-room";
import type { LiveRoom } from "../types";
import { NEXT_AFTER_RIGHT_MS } from "../engine";
import type { RegattaGame } from "./regatta";

const metres = (room: LiveRoom, team: number) => (room.game as RegattaGame).canoes[team]!.m;
const hit = (room: LiveRoom, who: string, now: number, optionId = "a") => must(room, who, { do: "answer", n: room.players.find((p) => p.id === who)!.run!.n, optionId }, now);
const next = (room: LiveRoom, who: string, now: number) => must(room, who, { do: "next" }, now);

describe("The River Chooses", () => {
  it("moves a canoe on a right answer and never back on a wrong one", () => {
    const { room, now } = started(lobby("regatta", 2));
    const on = hit(room, "p0", now + 5_000);
    expect(metres(on, 0)).toBeGreaterThan(40);
    const after = hit(next(on, "p0", now + 7_000), "p0", now + 9_000, "b");
    expect(metres(after, 0)).toBe(metres(on, 0));
  });

  it("gives a power stroke a hard question and twice the distance", () => {
    const { room, now } = started(lobby("regatta", 2));
    const steady = metres(hit(room, "p0", now + 5_000), 0);
    let r = must(room, "p0", { do: "choose", value: "power" }, now + 1_000);
    r = next(hit(r, "p0", now + 2_000, "b"), "p0", now + 11_000);
    expect(r.cards[r.players[0]!.run!.card!]!.difficulty).toBe(3);
    expect(metres(hit(r, "p0", now + 20_000), 0)).toBeCloseTo(steady * 2);
  });

  it("goes further when two of a crew are right together, but not when one is right twice", () => {
    const { room, now } = started(lobby("regatta", 4)); // p0 and p2 against p1 and p3
    const one = hit(room, "p0", now + 5_000);
    const both = hit(one, "p2", now + 7_000);
    expect(metres(both, 0) - metres(one, 0)).toBeCloseTo(metres(one, 0) * 1.5);
    const again = hit(next(one, "p0", now + 5_000 + NEXT_AFTER_RIGHT_MS), "p0", now + 8_000);
    expect(metres(again, 0)).toBeCloseTo(metres(one, 0) * 2);
  });

  it("is level between a crew of one and a crew of three who are all right", () => {
    let room = lobby("regatta", 4);
    for (const p of ["p1", "p2", "p3"]) room = must(room, "p0", { do: "team", team: 1, player: p }, room.createdAt);
    const begun = started(room);
    let r = hit(begun.room, "p0", begun.now + 5_000);
    [1, 2, 3].forEach((i) => (r = hit(r, `p${i}`, begun.now + 5_000 * i)));
    expect(metres(r, 1)).toBeCloseTo(metres(r, 0));
  });

  it("ends when a canoe reaches the sea, and that crew wins", () => {
    let { room, now } = started(lobby("regatta", 2));
    for (let i = 0; i < 40 && room.status === "running"; i++) {
      now += 5_000;
      room = hit(alive(room, now), "p0", now);
      if (room.status === "running") room = next(room, "p0", (now += 1_500));
    }
    expect(room.status).toBe("over");
    expect(metres(room, 0)).toBe(1_000);
  });
});

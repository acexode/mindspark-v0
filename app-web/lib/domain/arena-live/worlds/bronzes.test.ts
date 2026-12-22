import { describe, expect, it } from "vitest";
import { alive, lobby, must, started } from "@/tests/helpers/live-room";
import { act } from "../act";
import { advance } from "../engine";
import type { LiveRoom } from "../types";
import { viewFor } from "../view";
import { canVote, countVotes, DIVES, PIECES, worthOf, type BronzesGame, type Dive, type PieceId, type Vote } from "./bronzes";

const game = (room: LiveRoom) => room.game as BronzesGame;
const dive = (room: LiveRoom, team: number): Dive => game(room).dives[team]!;

/** Everyone answers (those named are right), and the round is settled. */
function round(room: LiveRoom, now: number, right: string[]): { room: LiveRoom; now: number } {
  let r = alive(room, now);
  for (const p of room.players) r = must(r, p.id, { do: "answer", n: room.round!.index, optionId: right.includes(p.id) ? "a" : "b" }, now + 5_000);
  return { room: advance(r, now + 6_000), now: now + 6_000 };
}

function vote(room: LiveRoom, now: number, votes: Record<string, Vote>): { room: LiveRoom; now: number } {
  let r = room;
  for (const [who, value] of Object.entries(votes)) r = must(r, who, { do: "choose", value }, now + 1_000);
  const until = r.round!.until;
  return { room: advance(alive(r, until), until), now: until };
}

describe("Bring Them Home", () => {
  it("lifts a piece worth the depth when half the crew is right, and one more when all are", () => {
    const begun = started(lobby("bronzes", 4)); // p0 and p2 against p1 and p3
    const { room } = round(begun.room, begun.now, ["p0", "p1", "p3"]);
    expect(dive(room, 0).net.map((b) => b.worth)).toEqual([1]);
    expect(dive(room, 1).net.map((b) => b.worth)).toEqual([2]);
    expect(PIECES[dive(room, 0).net[0]!.id].depth).toBe(1);
  });

  it("takes the net when fewer than half are right, and never what is home", () => {
    let at = started(lobby("bronzes"));
    at = vote((at = round(at.room, at.now, ["p0"])).room, at.now, { p0: "up" });
    expect(worthOf(dive(at.room, 0).home)).toBe(2);
    at = vote((at = round(at.room, at.now, ["p0"])).room, at.now, { p0: "deeper" });
    expect(worthOf(dive(at.room, 0).net)).toBe(2);
    at = round(at.room, at.now, []);
    expect(dive(at.room, 0).net).toEqual([]);
    expect(worthOf(dive(at.room, 0).home)).toBe(2);
    expect(game(at.room).hoard).toHaveLength(1);
    expect(dive(at.room, 0).depth).toBe(2);
  });

  it("does what most of the crew votes for, and the safer thing on a tie", () => {
    expect(countVotes(["deeper", "deeper", "up"])).toEqual({ vote: "deeper", votes: 2 });
    expect(countVotes(["deeper", "stay"]).vote).toBe("stay");
    expect(countVotes(["deeper", "up", "stay"]).vote).toBe("up");
    expect(countVotes([]).vote).toBe("stay");
  });

  it("rises two steps when the net goes up, and never above the first", () => {
    let at = started(lobby("bronzes"));
    for (let i = 0; i < 3; i++) at = vote((at = round(at.room, at.now, ["p0"])).room, at.now, { p0: "deeper" });
    expect(dive(at.room, 0).depth).toBe(4);
    at = vote((at = round(at.room, at.now, ["p0"])).room, at.now, { p0: "up" });
    expect(dive(at.room, 0).depth).toBe(2);
    expect(worthOf(dive(at.room, 0).home)).toBe(2 + 3 + 4 + 5);
  });

  it("refuses a vote that makes no sense, or at the wrong moment", () => {
    const begun = started(lobby("bronzes"));
    expect(act(begun.room, "p0", { do: "choose", value: "deeper" }, begun.now).error).toBeDefined();
    const { room, now } = round(begun.room, begun.now, ["p0"]);
    expect(act(room, "p1", { do: "choose", value: "up" }, now).error).toBeDefined();
    expect(act(room, "p0", { do: "choose", value: "sideways" }, now).error).toBeDefined();
    expect(canVote({ ...dive(room, 0), depth: 5 }, "deeper")).toBe(false);
  });

  it("shows votes to the crew and not to the others", () => {
    const begun = started(lobby("bronzes", 4));
    const { room, now } = round(begun.room, begun.now, ["p0", "p2"]);
    const voted = must(room, "p0", { do: "choose", value: "up" }, now);
    const seen = (who: string) => viewFor(voted, who, false, now);
    expect((seen("p2").game as BronzesGame).votes).toEqual({ p0: "up" });
    expect((seen("p1").game as BronzesGame).votes).toEqual({});
    expect(JSON.stringify(seen("p1").players)).not.toContain("up\"");
  });

  it("brings the net home on the last round only when the crew is right", () => {
    let at = started(lobby("bronzes"));
    for (let i = 0; i < DIVES - 1; i++) at = vote((at = round(at.room, at.now, ["p0", "p1"])).room, at.now, {});
    expect(at.room.feed.some((e) => e.kind === "last")).toBe(true);
    at = round(at.room, at.now, ["p0"]);
    expect(act(at.room, "p0", { do: "choose", value: "stay" }, at.now).error).toBeDefined();
    expect(worthOf(dive(at.room, 0).home)).toBe(DIVES * 2);
    expect(worthOf(dive(at.room, 1).home)).toBe(0);
    expect(at.room.players[0]!.stat).toBeCloseTo(DIVES * 2);
    const over = advance(alive(at.room, at.room.round!.until), at.room.round!.until);
    expect(viewFor(over, "p0", true, at.now).winners).toEqual([0]);
  });

  it("gives a crew every kind at a depth before any comes twice", () => {
    let at = started(lobby("bronzes"));
    const seen: PieceId[] = [];
    for (let i = 0; i < 3; i++) {
      at = vote((at = round(at.room, at.now, ["p0"])).room, at.now, {});
      seen.push(dive(at.room, 0).net.at(-1)!.id);
    }
    expect(new Set(seen).size).toBe(3);
  });
});

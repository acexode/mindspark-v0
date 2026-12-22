import { describe, expect, it } from "vitest";
import { act } from "@/lib/domain/arena-live/act";
import { alive, lobby, must, started, T0 } from "@/tests/helpers/live-room";
import { advance, NEXT_AFTER_RIGHT_MS } from "../engine";
import type { LiveRoom } from "../types";
import { viewFor } from "../view";
import { DAY_MS, held, landFor, rainFor, STORM_EVERY_MS, type GreenWallGame, type Patch } from "./green-wall";
import { aims, canAim, friends, landOf, lonely, stepAim, wayTo } from "./green-wall-aim";
import { around, layLand } from "./hex";

const game = (room: LiveRoom) => room.game as GreenWallGame;
const seat = (room: LiveRoom, id: string) => room.players.find((p) => p.id === id)!;
const hit = (room: LiveRoom, who: string, now: number, optionId = "a") => must(room, who, { do: "answer", n: seat(room, who).run!.n, optionId }, now);
const tile = (room: LiveRoom, id: string) => game(room).tiles.find((t) => t.id === id)!;
/** Gives patches to a village by hand, to set a scene up. */
function give(room: LiveRoom, team: number, ids: string[], hurt?: boolean): LiveRoom {
  const next = structuredClone(room);
  for (const id of ids) Object.assign(tile(next, id), { team, hurt });
  return next;
}
/** Five to a village, so that one right answer is one patch. */
const full = (teams = 2) => started(lobby("green-wall", teams * 5, teams));

describe("the land", () => {
  it.each([2, 3, 4])("is fair and joined up for %i villages, whatever the seed", (teams) => {
    for (let s = 0; s < 25; s++) {
      const plots = layLand(teams, `s${s}`);
      const land = landOf(plots);
      const homes = plots.filter((p) => p.home !== undefined).sort((a, b) => a.home! - b.home!);
      expect(homes).toHaveLength(teams);
      expect(plots.length).toBeGreaterThanOrEqual(50);
      expect(plots.length).toBeLessThanOrEqual(80);
      // The same amounts of rock and water at the same distances from every village.
      const rings = homes.map((h) => {
        const seen = new Map([[h.id, 0]]);
        const queue = [h.id];
        for (let id = queue.shift(); id; id = queue.shift()) {
          for (const n of around(id)) {
            if (!land.has(n) || seen.has(n) || land.get(n)!.ground === "rock") continue;
            seen.set(n, seen.get(id)! + 1);
            queue.push(n);
          }
        }
        expect(seen.size).toBe(plots.filter((p) => p.ground !== "rock").length);
        return plots.filter((p) => p.ground === "water").map((p) => seen.get(p.id)!).sort().join();
      });
      expect(new Set(rings).size).toBe(1);
      expect(homes.every((h) => around(h.id).filter((n) => land.get(n)?.ground === "sand").length === 6)).toBe(true);
    }
  });

  it("is the same in the lobby as in the game", () => {
    const room = lobby("green-wall", 4);
    expect(game(started(room).room).tiles).toEqual(landFor(room));
  });
});

describe("The Green Wall", () => {
  it("plants the patch you chose on a right answer, and takes nothing on a wrong one", () => {
    const { room, now } = full();
    const target = aims(landOf(game(room).tiles), 0).at(-1)!.id;
    const chosen = must(room, "p0", { do: "choose", value: target }, now + 1_000);
    const missed = hit(chosen, "p0", now + 5_000, "b");
    expect(game(missed).tiles).toEqual(game(chosen).tiles);
    const right = hit(chosen, "p0", now + 5_000);
    expect(tile(right, target).team).toBe(0);
    expect(held(game(right).tiles, 0)).toBe(2);
    expect(seat(right, "p0").stat).toBe(1);
  });

  it("refuses a patch that is out of reach, and always leaves everyone aiming at one that is not", () => {
    const { room, now } = full(3);
    const land = landOf(game(room).tiles);
    const far = game(room).tiles.find((t) => !canAim(land, t.id, 0))!;
    expect(act(room, "p0", { do: "choose", value: far.id }, now + 1_000).error).toBeTruthy();
    expect(act(room, "p0", { do: "choose", value: "nonsense" }, now + 1_000).error).toBeTruthy();
    expect(room.players.every((p) => canAim(land, p.choice!, p.team))).toBe(true);
    // Teammates are sent to different places.
    expect(new Set(room.players.map((p) => p.choice)).size).toBeGreaterThan(9);
  });

  it("needs two right answers for a rival’s patch, and the owner can mend it in between", () => {
    const { room: first, now } = full();
    const home = game(first).tiles.find((t) => t.home === 0)!.id;
    const spot = around(home)[0]!;
    let room = give(first, 1, [spot]);
    room = must(room, "p0", { do: "choose", value: spot }, now + 1_000);
    const trampled = hit(room, "p0", now + 5_000);
    expect(tile(trampled, spot)).toMatchObject({ team: 1, hurt: true });
    expect(seat(trampled, "p0").choice).toBe(spot);
    const taken = hit(must(trampled, "p0", { do: "next" }, now + 5_000 + NEXT_AFTER_RIGHT_MS), "p0", now + 9_000);
    expect(tile(taken, spot)).toMatchObject({ team: 0, hurt: undefined });
    const mended = hit(must(trampled, "p1", { do: "choose", value: spot }, now + 6_000), "p1", now + 7_000);
    expect(tile(mended, spot)).toMatchObject({ team: 1, hurt: undefined });
  });

  it("never loses a village itself", () => {
    const { room } = full();
    const home = game(room).tiles.find((t) => t.home === 1)!.id;
    expect(canAim(landOf(game(give(room, 0, around(home))).tiles), home, 0)).toBe(false);
  });

  it("warns, then takes the lonely patches in a storm and leaves the joined-up ones", () => {
    const { room: first, now } = full();
    const home = game(first).tiles.find((t) => t.home === 0)!.id;
    const [a, b, , d] = around(home);
    const before = give(first, 0, [a!, b!, d!]);
    const warned = advance(alive(before, now + 20_000), now + 20_000);
    expect(warned.feed.some((e) => e.kind === "wind")).toBe(true);
    const lonelyOnes = game(warned).tiles.filter((t) => lonely(landOf(game(warned).tiles), t)).map((t) => t.id);
    expect(lonelyOnes).toEqual([d]);
    const after = advance(alive(warned, now + STORM_EVERY_MS), now + STORM_EVERY_MS);
    expect(tile(after, d!).team).toBeUndefined();
    expect(tile(after, a!).team).toBe(0);
    expect(tile(after, home).team).toBe(0);
    expect(game(after).last!.lost).toEqual([{ id: d, team: 0 }]);
    expect(game(after).storm!.n).toBe(2);
  });

  it("gives a small village the same growth as a big one", () => {
    let room = lobby("green-wall", 6);
    for (const p of ["p1", "p2", "p3", "p4", "p5"]) room = must(room, "p0", { do: "team", team: 1, player: p }, T0);
    const begun = started(room);
    const five = begun.room as LiveRoom<GreenWallGame>;
    expect(rainFor(five, 0, begun.now)).toBe(5);
    expect(rainFor(five, 1, begun.now)).toBe(1);
    expect(held(game(hit(begun.room, "p0", begun.now + 5_000)).tiles, 0)).toBeGreaterThanOrEqual(6);
  });

  it("counts a water hole as three", () => {
    const { room } = full();
    const water = game(room).tiles.find((t) => t.ground === "water")!.id;
    expect(viewFor(give(room, 1, [water]), "p0", true, T0).scores[1]).toEqual({ score: 4, label: "4 patches" });
  });

  it("does not tell a rival where you are aiming", () => {
    const { room, now } = full();
    const seen = viewFor(room, "p0", true, now);
    expect(seen.players.filter((p) => p.team === 0).every((p) => p.choice)).toBe(true);
    expect(seen.players.filter((p) => p.team === 1).every((p) => p.choice === undefined)).toBe(true);
  });

  it("lets the arrow keys reach every place there is to plant", () => {
    const { room } = full(4);
    const home = game(room).tiles.find((t) => t.home === 0)!.id;
    const land = landOf(game(give(room, 0, around(home))).tiles as Patch[]);
    const all = aims(land, 0).map((t) => t.id);
    const found = new Set([all[0]!]);
    for (const id of found) for (const way of ["left", "right", "up", "down"] as const) {
      const to = stepAim(land, 0, id, way);
      if (to) found.add(to);
    }
    expect([...found].sort()).toEqual([...all].sort());
    expect(wayTo("0,0", "2,0")).toBe("east");
    expect(friends(land, all[0]!, 0)).toBeGreaterThan(0);
  });

  it("plays a whole day with computers: the land fills, storms bite, and nobody is left behind", () => {
    let room = lobby("green-wall", 1, 3);
    for (let i = 1; i < 12; i++) room = must(room, "p0", { do: "add-bot", team: i % 3, level: "fair" }, T0);
    const begun = started(room);
    let r = begun.room;
    let lost = 0;
    for (let s = 1; s <= DAY_MS / 5_000; s++) {
      r = advance(alive(r, begun.now + s * 5_000), begun.now + s * 5_000);
      lost += r.feed.find((e) => e.kind === "storm" && e.at === begun.now + s * 5_000)?.value ?? 0;
    }
    expect(r.status).toBe("over");
    const land = game(r).tiles.filter((t) => t.ground !== "rock");
    expect(land.filter((t) => t.team !== undefined).length / land.length).toBeGreaterThan(0.6);
    expect(lost).toBeGreaterThan(3);
    expect(Math.min(...viewFor(r, "p0", true, r.overAt!).scores.map((s) => s.score))).toBeGreaterThan(4);
  });
});

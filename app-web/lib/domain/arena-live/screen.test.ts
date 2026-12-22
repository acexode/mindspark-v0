import { describe, expect, it } from "vitest";
import { act, join } from "./act";
import { advance } from "./engine";
import { buildScreenView } from "./live-view";
import { hasScreen, isWatching, leadOf, ownsRoom, SCREEN_GONE_MS, screenDown, screenUp } from "./screen";
import { COUNTDOWN_MS, WORLD_IDS, type LiveRoom, type RoomCard, type WorldId } from "./types";

const T0 = Date.parse("2026-12-22T10:00:00Z");
const cards: RoomCard[] = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, difficulty: ((i % 3) + 1) as 1 | 2 | 3, order: ["a", "b", "c", "d"], key: "a", graceMs: 2_000, limitMs: 9_000 }));

function lobby(world: WorldId): LiveRoom {
  let room: LiveRoom = {
    code: "KNR47", world, status: "lobby", hostId: "h", level: "secondary", classLevel: "SS2", subjectId: "s", teamCount: 3, players: [], seed: "seed", version: 0, createdAt: T0,
    cards, game: null, feed: [], eventCount: 0, games: 0,
  };
  room = join(room, "profile-host", "h", T0).room;
  room = join(room, "profile-friend", "f", T0).room;
  for (let i = 0; i < 7; i++) room = act(room, "h", { do: "add-bot", team: i % 3, level: "fair" }, T0).room;
  return room;
}

/** A game played on for a while, with the host answering wrongly whenever they can. */
function* playing(world: WorldId): Generator<[LiveRoom, number]> {
  let room = act(lobby(world), "h", { do: "start" }, T0).room;
  for (let now = T0; now < T0 + COUNTDOWN_MS + 120_000; now += 500) {
    room = advance({ ...room, players: room.players.map((p) => ({ ...p, seenAt: now })) }, now);
    const me = room.players.find((p) => p.id === "h")!;
    if (room.status === "running" && room.begun) {
      const n = me.run ? me.run.n : room.round!.index;
      room = act(room, "h", { do: "next" }, now).room;
      room = act(room, "h", { do: "answer", n, optionId: "b" }, now).room;
    }
    yield [room, now];
  }
}

describe.each(WORLD_IDS)("the big screen in %s", (world) => {
  it("shows the world and never a question, a plan or how one person is doing", () => {
    let seen = 0;
    for (const [room, now] of playing(world)) {
      const view = buildScreenView(room, "Mathematics", now);
      expect(isWatching(view)).toBe(true);
      expect(view.card ?? view.reveal ?? view.missed ?? view.myChoice).toBeUndefined();
      expect(view.players.every((p) => p.choice === undefined && p.ok === undefined && p.right + p.wrong + p.streak + p.stat === 0)).toBe(true);
      expect(view.feed.some((e) => e.kind === "miss")).toBe(false);
      const sent = JSON.stringify(view);
      for (const secret of ["profile-", '"key"', '"cards"', '"given"', '"order"']) expect(sent).not.toContain(secret);
      const game = view.game as { votes?: object; dives?: Array<{ net: Array<{ by: string[] }> }>; last?: { posts?: object[] } } | null;
      if (game?.votes) expect(game.votes).toEqual({});
      expect(game?.dives?.some((d) => d.net.some((b) => b.by.length > 0)) ?? false).toBe(false);
      expect(game?.last?.posts?.some((p) => "ok" in p) ?? false).toBe(false);
      if (view.scores.some((s) => s.score > 0)) seen += 1;
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe("who may put a room on a screen", () => {
  const room = lobby("regatta");
  it.each([["profile-host", true], ["profile-friend", false], ["", false]])("%s: %s", (id, ok) => expect(ownsRoom(room, id)).toBe(ok));
  it("goes with the room when the host leaves", () => {
    const left = act(room, "h", { do: "leave" }, T0).room;
    expect(ownsRoom(left, "profile-host")).toBe(false);
    expect(ownsRoom(left, "profile-friend")).toBe(true);
  });
});

describe("a screen coming on and going off", () => {
  const room = lobby("regatta");
  it("wakes the room once, not every time it is heard from", () => {
    const on = screenUp(room, T0);
    expect(on.version).toBe(room.version + 1);
    expect(screenUp(on, T0 + 12_000).version).toBe(on.version);
    expect(hasScreen(on, T0 + SCREEN_GONE_MS - 1)).toBe(true);
    expect(hasScreen(on, T0 + SCREEN_GONE_MS)).toBe(false);
    expect(hasScreen(screenDown(on), T0)).toBe(false);
    expect(screenDown(room)).toBe(room);
  });
  it("stays up for the next game", () => {
    const over = { ...screenUp(room, T0), status: "over" as const };
    expect(hasScreen(act(over, "h", { do: "again" }, T0).room, T0)).toBe(true);
  });
});

describe("whose lead it is", () => {
  const s = (...n: number[]) => n.map((score) => ({ score, label: String(score) }));
  it.each([
    [s(0, 0), { front: [0, 1], by: 0, even: true }],
    [s(10, 4), { front: [0], by: 6, even: false }],
    [s(4, 10, 7), { front: [1], by: 3, even: false }],
    [s(9, 9, 2), { front: [0, 1], by: 0, even: false }],
  ])("%j", (scores, lead) => expect(leadOf(scores)).toEqual(lead));
});

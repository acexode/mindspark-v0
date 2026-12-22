import { describe, expect, it } from "vitest";
import { alive, lobby, must, started, T0 } from "@/tests/helpers/live-room";
import { act, join, leads } from "./act";
import { advance, NEXT_AFTER_WRONG_MS } from "./engine";
import { callSign, readCode, roomCode } from "./names";
import { movePoster, posterRoom, posterView } from "./poster";
import { AWAY_MS, EMPTY_MS, MAX_PLAYERS, WORLD_IDS } from "./types";
import { viewFor } from "./view";
import type { RegattaGame } from "./worlds/regatta";

describe("the lobby", () => {
  it("deals people round the teams and gives each a different call sign", () => {
    const room = lobby("regatta", 9, 3);
    expect([0, 1, 2].map((t) => room.players.filter((p) => p.team === t).length)).toEqual([3, 3, 3]);
    expect(new Set(room.players.map((p) => p.name)).size).toBe(9);
  });

  it("gives someone who comes back the same seat", () => {
    const room = lobby("regatta", 3);
    expect(join(room, "profile-1", "other", T0).playerId).toBe("p1");
  });

  it("only the host runs the room, until the host goes quiet", () => {
    const room = lobby("regatta", 3);
    expect(act(room, "p1", { do: "teams", count: 3 }, T0).error).toBeTruthy();
    expect(act(room, "p1", { do: "team", team: 1, player: "p2" }, T0).room.players.find((p) => p.id === "p2")!.team).toBe(room.players[2]!.team);
    const later = T0 + AWAY_MS + 1;
    expect(leads({ ...room, players: room.players.map((p) => (p.id === "p1" ? { ...p, seenAt: later } : p)) }, "p1", later)).toBe(true);
  });

  it("will not start with an empty team, and passes the host on when they leave", () => {
    const room = lobby("regatta", 1);
    expect(act(room, "p0", { do: "start" }, T0).error).toMatch(/every team/i);
    expect(must(lobby("regatta", 3), "p0", { do: "leave" }, T0).hostId).toBe("p1");
  });

  it("moves people off a team that is taken away, and mixes people and computers when shuffling", () => {
    let room = lobby("regatta", 4, 4);
    room = must(room, "p0", { do: "teams", count: 2 }, T0);
    expect(room.players.every((p) => p.team < 2)).toBe(true);
    for (let i = 0; i < 4; i++) room = must(room, "p0", { do: "add-bot", team: 1, level: "easy" }, T0);
    room = must(room, "p0", { do: "shuffle" }, T0);
    for (const t of [0, 1]) expect(room.players.filter((p) => p.team === t && p.bot === undefined)).toHaveLength(2);
  });

  it("is full at forty, but a computer makes way for a person", () => {
    const full = lobby("regatta", MAX_PLAYERS);
    expect(join(full, "late", "x", T0).error).toMatch(/full/);
    const withBot = must(lobby("regatta", MAX_PLAYERS - 1), "p0", { do: "add-bot", team: 0, level: "fair" }, T0);
    expect(join(withBot, "late", "x", T0).room.players.some((p) => p.bot !== undefined)).toBe(false);
  });
});

describe("a sprint", () => {
  it("gives each player their own questions, and holds one back after a wrong answer", () => {
    const { room, now } = started(lobby("regatta", 2));
    const [a, b] = room.players;
    expect(a!.run!.card).not.toBeNull();
    expect(a!.run!.card).not.toBe(b!.run!.card);
    const wrong = act(room, "p0", { do: "answer", n: a!.run!.n, optionId: "b" }, now + 5_000);
    expect(wrong.answered).toMatchObject({ ok: false, first: true });
    expect(act(wrong.room, "p0", { do: "next" }, now + 6_000).error).toBeTruthy();
    expect(must(wrong.room, "p0", { do: "next" }, now + 5_000 + NEXT_AFTER_WRONG_MS).players[0]!.run!.n).toBe(a!.run!.n + 1);
  });

  it("does not take the same answer twice", () => {
    const { room, now } = started(lobby("regatta", 2));
    const n = room.players[0]!.run!.n;
    const once = must(room, "p0", { do: "answer", n, optionId: "a" }, now + 3_000);
    expect(act(once, "p0", { do: "answer", n, optionId: "a" }, now + 3_001).error).toBeTruthy();
    expect(once.players[0]!.right).toBe(1);
  });

  it("comes to the same end however often it is looked at", () => {
    let room = lobby("regatta", 1);
    for (const team of [0, 1, 1]) room = must(room, "p0", { do: "add-bot", team, level: "strong" }, T0);
    const begun = started(room);
    let often = begun.room;
    for (let t = begun.now; t <= begun.now + 200_000; t += 700) often = advance(alive(often, t), t);
    const once = advance(alive(begun.room, begun.now + 200_000), often.overAt ?? begun.now + 200_000);
    expect((often.game as RegattaGame).canoes.map((c) => Math.round(c.m))).toEqual((once.game as RegattaGame).canoes.map((c) => Math.round(c.m)));
    expect((once.game as RegattaGame).canoes.some((c) => c.m > 200)).toBe(true);
  });

  it("ends when everyone has gone", () => {
    const { room, now } = started(lobby("regatta", 2));
    expect(advance(room, now + EMPTY_MS + 1).status).toBe("over");
  });
});

describe("rounds", () => {
  const answer = (room: ReturnType<typeof lobby>, who: string, optionId: string, now: number) => must(room, who, { do: "answer", n: room.round!.index, optionId }, now);

  it("closes as soon as everyone is in, shows the answer, and moves on when all are ready", () => {
    const { room: begun, now } = started(lobby("bronzes", 2));
    let room = begun;
    expect(room.round).toMatchObject({ index: 0, phase: "question" });
    room = answer(room, "p0", "a", now + 4_000);
    expect(advance(room, now + 6_000).round!.phase).toBe("question");
    room = advance(answer(room, "p1", "b", now + 6_000), now + 6_800);
    expect(room.round!.phase).toBe("reveal");
    room = must(must(room, "p0", { do: "ready" }, now + 7_000), "p1", { do: "ready" }, now + 7_100);
    room = advance(room, now + 11_000);
    expect(room.round).toMatchObject({ index: 1, phase: "question" });
    expect(room.players[0]).toMatchObject({ right: 1, wrong: 0, answer: undefined });
  });

  it("does not wait for someone who has gone quiet", () => {
    let { room, now } = started(lobby("bronzes", 2));
    now += 4_000;
    room = { ...room, players: room.players.map((p) => (p.id === "p1" ? { ...p, seenAt: now - AWAY_MS - 1 } : p)) };
    expect(advance(answer(room, "p0", "a", now), now + 1_000).round!.phase).toBe("reveal");
  });

  it("keeps who was right, and other teams' plans, hidden until the round is settled", () => {
    const { room: begun, now } = started(lobby("bronzes", 4));
    const room = answer({ ...begun, players: begun.players.map((p) => ({ ...p, choice: "plan" })) }, "p0", "a", now + 2_000);
    const view = viewFor(room, "p1", false, now + 2_100);
    const other = view.players.find((p) => p.id === "p0")!;
    expect(other).toMatchObject({ in: true, ok: undefined, choice: undefined });
    expect(view.players.find((p) => p.id === "p3")!.choice).toBe("plan");
    expect(JSON.stringify(view)).not.toMatch(/profile-|"key"|"cards"/);
  });

  it("runs to the end by the clock alone and can be played again with the same people", () => {
    const { room, now } = started(lobby("bronzes", 3));
    let end = room;
    for (let t = now; end.status === "running" && t < now + 900_000; t += 5_000) end = advance(alive(end, t), t);
    expect(end.status).toBe("over");
    const again = must(end, "p0", { do: "again" }, end.overAt! + 1_000);
    expect(again).toMatchObject({ status: "lobby", games: 1, feed: [] });
    expect(again.players).toHaveLength(3);
    expect(again.begun).toBeUndefined();
  });
});

describe("posters", () => {
  it("every world plays itself to the end on the front page", () => {
    for (const world of WORLD_IDS) {
      let room = posterRoom(world, T0, 0);
      for (let t = T0; room.status === "running" && t < T0 + 900_000; t += 2_000) room = movePoster(room, t);
      expect(room.status, world).toBe("over");
      expect(room.round ? room.round.index + 1 : 8, world).toBe(8);
      expect(Math.max(...posterView(room, T0).scores.map((s) => s.score)), world).toBeGreaterThan(0);
    }
  });
});

describe("codes and names", () => {
  it("reads a code however it is typed, and refuses anything else", () => {
    const code = roomCode(() => 0.5);
    expect(readCode(` ${code.toLowerCase().slice(0, 2)}-${code.slice(2)} `)).toBe(code);
    expect(readCode("ABC")).toBeNull();
    expect(readCode("O0O0O")).toBeNull();
  });
  it("never repeats a name in a room", () => {
    const taken = new Set<string>();
    for (let i = 0; i < 100; i++) taken.add(callSign(`${i}`, taken));
    expect(taken.size).toBe(100);
  });
});

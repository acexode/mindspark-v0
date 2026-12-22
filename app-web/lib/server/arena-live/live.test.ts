// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COUNTDOWN_MS, type LiveRoom } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { readArena } from "@/lib/domain/arena/types";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import * as auth from "@/lib/server/auth";
import { readEvidence } from "@/lib/server/evidence/store";
import { readProfile, readProfileById, writeProfile } from "@/lib/server/profile/store";
import { clearTestCookies, testCookies } from "@/tests/helpers/cookie-jar";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { collect, enterRoom, hostScreen, liveView, openRoom, playRoom } from "./play";
import { arenaRoomsEraser, getRoom, openScreen, watchRoom } from "./store";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000 });

const MATHS = "sec.mathematics";
type Cookie = ReturnType<typeof testCookies.get>;

/** A student in their own browser: `use()` switches the cookie jar to theirs. */
async function student(classLevel = "SS2", educationLevel: "secondary" | "undergraduate" = "secondary") {
  clearTestCookies();
  await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Tobi", classLevel, educationLevel, onboarded: true, selectedSubjectIds: [MATHS] });
  const profileId = (await auth.currentProfileId())!;
  const cookie: Cookie = testCookies.get("mindspark-session");
  const profile = (await readProfile())!;
  return {
    profileId,
    profile,
    use: () => {
      clearTestCookies();
      if (cookie) testCookies.set("mindspark-session", cookie.value);
    },
  };
}
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const view = (out: LiveView | { error: string }): LiveView => {
  if ("error" in out) throw new Error(out.error);
  return out;
};
const room = async (code: string) => (await getRoom(code)) as LiveRoom;

describe.each(STORE_MODES)("live rooms (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse("2026-12-22T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  async function game() {
    const a = await student();
    const opened = await openRoom(a.profileId, a.profile, { world: "regatta", subjectId: MATHS });
    if ("error" in opened) throw new Error(opened.error);
    const b = await student();
    const entered = await enterRoom(b.profileId, b.profile, opened.code);
    expect(entered).toHaveProperty("playerId");
    a.use();
    view(await playRoom(a.profileId, opened.code, { do: "start" }));
    later(COUNTDOWN_MS + 100);
    return { a, b, code: opened.code };
  }

  it("seats people who bring the code, and only at their own level", async () => {
    const { code, a, b } = await game();
    expect((await room(code)).players.map((p) => p.team)).toEqual([0, 1]);
    const u = await student("Year1", "undergraduate");
    expect(await enterRoom(u.profileId, u.profile, code)).toHaveProperty("error");
    expect(await enterRoom(b.profileId, b.profile, "ZZZZZ")).toHaveProperty("error");
    expect(await playRoom(u.profileId, code, { do: "ready" })).toHaveProperty("error");
    expect(a.profileId).not.toBe(b.profileId);
  });

  it("sends a question without its key, and nothing about who anyone is", async () => {
    const { code, a, b } = await game();
    const v = view(await playRoom(a.profileId, code, { do: "cheer", index: 0 }));
    expect(v.card!.question.options).toHaveLength(4);
    expect(v.reveal).toBeUndefined();
    const sent = JSON.stringify(v);
    for (const secret of [a.profileId, b.profileId, "correctOptionId", "explanation", '"key"', '"cards"', "Tobi"]) expect(sent).not.toContain(secret);
  });

  it("counts an answer as practice once, for the player who gave it", async () => {
    const { code, a, b } = await game();
    const { card } = view(await playRoom(a.profileId, code, { do: "cheer", index: 0 }));
    const stored = await room(code);
    const me = stored.players.find((p) => p.profileId === a.profileId)!;
    const key = stored.cards[me.run!.card!]!.key;
    later(6_000);
    const answer = { do: "answer", n: card!.n, optionId: key } as const;
    const both = await Promise.all([playRoom(a.profileId, code, answer), playRoom(a.profileId, code, answer)]);
    expect(both.filter((o) => "error" in o)).toHaveLength(1);
    const events = (await readEvidence(a.profileId)).filter((e) => e.k === "answer");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ src: "arena", q: card!.question.id, ok: true });
    expect(await readEvidence(b.profileId)).toHaveLength(0);
    expect((await room(code)).players.find((p) => p.id === me.id)!.right).toBe(1);
  });

  it("adds a finished game to each player's record once", async () => {
    const { code, a } = await game();
    const { card } = view(await playRoom(a.profileId, code, { do: "cheer", index: 0 }));
    const stored = await room(code);
    const key = stored.cards[stored.players[0]!.run!.card!]!.key;
    later(5_000);
    await playRoom(a.profileId, code, { do: "answer", n: card!.n, optionId: key });
    expect(await collect(a.profileId, code)).toEqual({ ok: false });
    // Everyone goes home: the room ends by itself.
    later(5 * 60_000);
    const over = await playRoom(a.profileId, code, { do: "cheer", index: 1 });
    expect(view(over).status).toBe("over");
    expect(view(over).winners).toEqual([0]);
    expect(await collect(a.profileId, code)).toEqual({ ok: true });
    expect(await collect(a.profileId, code)).toEqual({ ok: false });
    const mine = readArena((await readProfileById(a.profileId))!.arena).worlds.regatta!;
    expect(mine).toMatchObject({ games: 1, wins: 1 });
    expect(mine.total).toBeGreaterThan(20);
  });

  it("tells a watching screen what others do, and moves on by itself", async () => {
    const { code, a, b } = await game();
    const seen: LiveRoom[] = [];
    const stop = (await watchRoom(code, (r) => seen.push(r)))!;
    expect(seen).toHaveLength(1);
    b.use();
    await playRoom(b.profileId, code, { do: "cheer", index: 2 });
    expect(seen.at(-1)!.feed.at(-1)).toMatchObject({ kind: "cheer" });
    later(10 * 60_000);
    await vi.waitFor(() => expect(seen.at(-1)!.status).toBe("over"), { timeout: 5_000 });
    stop();
    expect(liveView(seen.at(-1)!, seen[0]!.players[0]!.id).status).toBe("over");
    expect(a.profileId).toBeTruthy();
  });

  it("puts a room on a big screen for its host only, without taking a seat", async () => {
    const { code, a, b } = await game();
    const seats = (await room(code)).players.length;
    const seen: LiveRoom[] = [];
    const stop = (await watchRoom(code, (r) => seen.push(r)))!;
    const first = await openScreen(code);
    const up = await room(code);
    expect(up.players).toHaveLength(seats);
    expect(hostScreen(up, b.profileId)).toBeNull();
    const screen = hostScreen(up, a.profileId)!;
    expect(screen.card).toBeUndefined();
    expect(JSON.stringify(screen)).not.toContain(a.profileId);
    // Players are told, so they can turn their own music down; and told again when it goes.
    expect(liveView(seen.at(-1)!, seen.at(-1)!.players[1]!.id).screen).toBe(true);
    // Reloading the screen opens the new one before the old one has gone: it never looks switched off.
    const second = await openScreen(code);
    await first.close();
    expect(liveView(seen.at(-1)!, seen.at(-1)!.players[1]!.id).screen).toBe(true);
    await second.close();
    expect(liveView(seen.at(-1)!, seen.at(-1)!.players[1]!.id).screen).toBe(false);
    stop();
  });

  it("lets go of a deleted student", async () => {
    const { code, a, b } = await game();
    expect(await arenaRoomsEraser.holds(a.profileId)).toBe(true);
    await arenaRoomsEraser.erase(a.profileId);
    expect(await arenaRoomsEraser.holds(a.profileId)).toBe(false);
    expect(JSON.stringify(await room(code))).not.toContain(a.profileId);
    expect(await arenaRoomsEraser.holds(b.profileId)).toBe(true);
  });

  it("starts at once against computers", async () => {
    const a = await student();
    const opened = await openRoom(a.profileId, a.profile, { world: "regatta", subjectId: MATHS, solo: true });
    const r = await room((opened as { code: string }).code);
    expect(r.status).toBe("running");
    expect([0, 1].map((t) => r.players.filter((p) => p.team === t).length)).toEqual([2, 2]);
    expect(r.players.filter((p) => p.bot === undefined)).toHaveLength(1);
  });
});

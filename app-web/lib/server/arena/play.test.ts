// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getQuestionById } from "@/lib/content/loader";
import { readArena } from "@/lib/domain/arena/types";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import { clearTestCookies } from "@/tests/helpers/cookie-jar";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import * as auth from "@/lib/server/auth";
import { readEvidence } from "@/lib/server/evidence/store";
import { readProfile, writeProfile } from "@/lib/server/profile/store";
import { arenaSubjectById } from "./bank";
import { answerArenaTurn, answerVersusTurn, finishArena, openArenaTurn, type TurnView } from "./play";
import { startMatch } from "./start";
import { getMatch } from "./store";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000 });

const MATHS = "sec.mathematics";
const T0 = Date.parse("2026-12-22T10:00:00Z");

async function student(classLevel = "SS2") {
  clearTestCookies();
  await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Tobi", classLevel, onboarded: true, selectedSubjectIds: [MATHS] });
  const profileId = (await auth.currentProfileId())!;
  return { profileId, profile: (await readProfile())! };
}

function firstTopic(classLevel = "SS2"): string {
  return arenaSubjectById(MATHS, classLevel)!.topics[0]!.topic.id;
}

function rightOption(questionId: string): string {
  return getQuestionById(questionId)!.correctOptionId!;
}

describe.each(STORE_MODES)("an Arena duel (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(() => clearTestCookies());

  it("never sends the answer key before an answer, counts each answer once, and rates the match once", async () => {
    const { profileId, profile } = await student();
    const started = await startMatch(profileId, profile, { mode: "duel", subjectId: MATHS, topicId: firstTopic() }, T0);
    if (!started.ok) throw new Error(started.message);
    const stored = (await getMatch(profileId, started.id))!;
    expect(stored.turns).toHaveLength(8);
    expect(stored.bot?.turns).toHaveLength(8);

    // A double tap on Start resumes the same match.
    expect(await startMatch(profileId, profile, { mode: "duel", subjectId: MATHS, topicId: firstTopic() }, T0 + 10)).toEqual({ ok: true, id: started.id });

    let now = T0 + 1_000;
    for (let i = 0; i < 8; i++) {
      const view = (await openArenaTurn(profileId, started.id, now)) as Extract<TurnView, { done: false }>;
      expect(view.done).toBe(false);
      expect(view.index).toBe(i);
      const text = JSON.stringify(view);
      for (const key of ["correctOptionId", "optionMisconceptions", "distractorRationale"]) expect(text).not.toContain(key);
      expect(Object.keys(view.question).sort()).toEqual(expect.arrayContaining(["id", "options", "stem"]));
      expect(Object.keys(view.question).every((k) => ["id", "options", "stem", "media"].includes(k))).toBe(true);
      expect(Object.keys(view).includes("bot")).toBe(false);
      expect(view.question.options.map((o) => o.id)).toEqual(stored.turns[i]!.order);

      const qid = stored.turns[i]!.questionId;
      const pick = i % 2 === 0 ? rightOption(qid) : view.question.options.find((o) => o.id !== rightOption(qid))!.id;
      now += 6_000;
      const answer = await answerArenaTurn(profileId, started.id, i, pick, now);
      expect("error" in answer).toBe(false);
      if ("error" in answer) return;
      expect(answer.correct).toBe(i % 2 === 0);
      expect(answer.correctOptionId).toBe(rightOption(qid));
      expect(answer.opponent).toEqual(stored.bot!.turns[i]);

      // A second answer to the same question is refused and records nothing.
      expect(await answerArenaTurn(profileId, started.id, i, pick, now + 100)).toEqual({ error: "That question has already been answered." });
      now += 2_000;
    }

    const events = (await readEvidence(profileId)).filter((e) => e.k === "answer");
    expect(events).toHaveLength(8);
    expect(events.every((e) => e.k === "answer" && e.src === "arena")).toBe(true);
    const afterAnswers = (await readProfile())!;
    expect(afterAnswers.xp).toBeGreaterThan(0);

    const result = await finishArena(profileId, started.id, false, now);
    if ("error" in result) throw new Error(result.error);
    expect(result.score).toBe(4);
    expect(result.outcome).toMatch(/win|draw|loss/);
    const rating = readArena((await readProfile())!.arena).ratings[MATHS]!;
    expect(rating.games).toBe(1);
    expect(rating.rating).toBe(result.ratingAfter);

    // Finishing again returns the same result and changes nothing.
    expect(await finishArena(profileId, started.id, false, now + 5_000)).toEqual(result);
    expect(readArena((await readProfile())!.arena).ratings[MATHS]!.games).toBe(1);
  });

  it("records nothing for a question left to time out, and sets aside a match left early", async () => {
    const { profileId, profile } = await student();
    const started = await startMatch(profileId, profile, { mode: "best", subjectId: MATHS, topicId: firstTopic() }, T0);
    if (!started.ok) throw new Error(started.message);
    await openArenaTurn(profileId, started.id, T0);
    const timedOut = await answerArenaTurn(profileId, started.id, 0, null, T0 + 60_000);
    expect(timedOut).toMatchObject({ correct: false, timedOut: true });
    expect((await readEvidence(profileId)).filter((e) => e.k === "answer")).toHaveLength(0);

    expect(await finishArena(profileId, started.id, false, T0 + 61_000)).toEqual({ error: "There are still questions to answer." });
    const left = await finishArena(profileId, started.id, true, T0 + 61_000);
    expect(left).toMatchObject({ abandoned: true });
    expect(readArena((await readProfile())!.arena).bests).toEqual({});
  });
});

describe.each(STORE_MODES)("gear, light and the map (%s)", (mode) => {
  useStoreMode(mode);

  it("spends gear only when it was earned, and keeps the light won on the student's map", async () => {
    const { profileId, profile } = await student();
    const topicId = firstTopic();
    const started = await startMatch(profileId, profile, { mode: "duel", subjectId: MATHS, topicId }, T0);
    if (!started.ok) throw new Error(started.message);
    const stored = (await getMatch(profileId, started.id))!;
    let now = T0;
    for (let i = 0; i < 8; i++) {
      const view = (await openArenaTurn(profileId, started.id, now, "generator")) as Extract<TurnView, { done: false }>;
      // Two right answers earn one charge, so the generator asked for every time runs on questions 3, 5 and 7.
      expect(view.gearUsed).toBe([2, 4, 6].includes(i) ? "generator" : undefined);
      now += 6_000;
      const answer = await answerArenaTurn(profileId, started.id, i, rightOption(stored.turns[i]!.questionId), now);
      if ("error" in answer) throw new Error(answer.error);
      expect(answer.won.you).toBe((i === 3 || i === 7 ? 2 : 1) * (view.gearUsed ? 2 : 1));
    }
    const result = await finishArena(profileId, started.id, false, now);
    if ("error" in result) throw new Error(result.error);
    expect(result).toMatchObject({ score: 8, light: 13, outcome: "win", cityBefore: 0, cityAfter: 62 });
    expect(readArena((await readProfile())!.arena).grid[topicId]).toMatchObject({ light: 62, wins: 1 });
  });

  it("records nothing at all for two players on one laptop", async () => {
    const { profileId, profile } = await student();
    const before = JSON.stringify(await readProfile());
    const started = await startMatch(profileId, profile, { mode: "versus", subjectId: MATHS, topicId: firstTopic() }, T0);
    if (!started.ok) throw new Error(started.message);
    const stored = (await getMatch(profileId, started.id))!;
    let now = T0;
    for (let i = 0; i < 8; i++) {
      await openArenaTurn(profileId, started.id, now);
      now += 6_000;
      const right = rightOption(stored.turns[i]!.questionId);
      expect(await answerArenaTurn(profileId, started.id, i, right, now)).toHaveProperty("error");
      const answer = await answerVersusTurn(profileId, started.id, i, { a: null, b: right }, now);
      expect(answer).toMatchObject({ versus: { aRight: false, bRight: true } });
    }
    expect(await finishArena(profileId, started.id, false, now)).toMatchObject({ outcome: "loss", light: 0, opponentLight: 10 });
    const after = (await readProfile())!;
    expect(after.xp).toBe(JSON.parse(before).xp);
    expect(readArena(after.arena)).toMatchObject({ ratings: {}, recent: [], grid: {} });
    expect((await readEvidence(profileId)).filter((e) => e.k === "answer")).toHaveLength(0);
  });
});

describe.each(STORE_MODES)("the weekly tournament (%s)", (mode) => {
  useStoreMode(mode);

  it("gives two students in the same class the same set, in the same order, and a new one next week", async () => {
    const a = await student();
    const first = await startMatch(a.profileId, a.profile, { mode: "weekly", subjectId: MATHS }, T0);
    const b = await student();
    const second = await startMatch(b.profileId, b.profile, { mode: "weekly", subjectId: MATHS }, T0 + 3 * 86_400_000);
    if (!first.ok || !second.ok) throw new Error("not started");
    const ma = (await getMatch(a.profileId, first.id))!;
    const mb = (await getMatch(b.profileId, second.id))!;
    expect(ma.turns).toHaveLength(12);
    expect(mb.turns.map((t) => [t.questionId, t.order])).toEqual(ma.turns.map((t) => [t.questionId, t.order]));
    expect(mb.setCode).toBe(ma.setCode);

    const c = await student();
    const nextWeek = await startMatch(c.profileId, c.profile, { mode: "weekly", subjectId: MATHS }, T0 + 7 * 86_400_000);
    if (!nextWeek.ok) throw new Error(nextWeek.message);
    expect((await getMatch(c.profileId, nextWeek.id))!.turns.map((t) => t.questionId)).not.toEqual(ma.turns.map((t) => t.questionId));
  });
});

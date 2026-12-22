import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadChallenges } from "@/lib/content/challenges-load";
import type { Challenge } from "@/lib/content/challenge-schema";
import { markStage, type StageAnswer } from "@/lib/domain/challenges/grade";
import { scoreAttempt } from "@/lib/domain/challenges/scoring";
import { challengeStateOf, startChallenge, withOutcome } from "@/lib/domain/challenges/state";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { applyChallengeResult } from "./record";

vi.mock("server-only", () => ({}));

const tiling = loadChallenges(path.join(process.cwd(), "content")).challenges.find((c) => c.id === "sec.challenge.tiling-a-room") as Challenge;

/** Answers for the tiling challenge: all right, or the money stages wrong. */
function answers(good: boolean): Record<string, StageAnswer> {
  return {
    s1: { kind: "numeric", value: 22.68, unit: "m2" },
    s2: { kind: "numeric", value: 63, unit: "count" },
    s3: { kind: "numeric", value: 18, unit: "count" },
    s4: { kind: "numeric", value: good ? 225000 : 1, unit: "NGN" },
    s5: { kind: "numeric", value: good ? 283824 : 1, unit: "NGN" },
    s6: { kind: "choice", optionId: good ? "a" : "c", reasonIds: good ? ["r1", "r3"] : ["r4", "r2"] },
  };
}

/** The server path without the request: start, mark each stage, score, record. */
function run(profile: StudentProfile, good: boolean, at: string): { profile: StudentProfile; events: EvidenceEvent[] } {
  let state = startChallenge(challengeStateOf(profile), tiling.id, at, true);
  for (const stage of tiling.stages) {
    const answer = answers(good)[stage.id];
    let outcome = markStage(stage, answer, 0);
    state = withOutcome(state, tiling.id, stage.id, answer, outcome);
    if (!outcome.settled) {
      outcome = markStage(stage, answer, 1);
      state = withOutcome(state, tiling.id, stage.id, answer, outcome);
    }
  }
  const active = state.active[tiling.id];
  const attempt = scoreAttempt(tiling, active, state, at);
  const events: EvidenceEvent[] = [];
  return { profile: applyChallengeResult({ ...profile, challenges: state }, tiling, active, attempt, at.slice(0, 10), events), events };
}

describe("applyChallengeResult", () => {
  it("counts the first finish for each concept, with one challenge evidence event each, and adds the run's XP", () => {
    const { profile, events } = run(DEFAULT_STUDENT_PROFILE, true, "2026-12-21T10:00:00.000Z");
    const concepts = [...new Set(tiling.stages.flatMap((s) => s.conceptIds))];
    expect(events).toHaveLength(concepts.length);
    expect(events.every((e) => e.k === "answer" && e.src === "challenge" && e.ok)).toBe(true);
    for (const id of concepts) expect(profile.mastery[id]?.score).toBeGreaterThan(0);
    const attempt = profile.challenges?.attempts.at(-1);
    expect(attempt?.percent).toBe(100);
    expect(profile.xp).toBe(attempt?.xp.awarded);
    expect(attempt?.xp.total).toBe(50 + 15);
  });

  it("records a weak concept as not shown when its stages earned too little", () => {
    const { events } = run(DEFAULT_STUDENT_PROFILE, false, "2026-12-21T10:00:00.000Z");
    expect(events.some((e) => e.k === "answer" && !e.ok)).toBe(true);
  });

  it("does not count a replay for mastery again, and adds only the improvement in XP", () => {
    const first = run(DEFAULT_STUDENT_PROFILE, false, "2026-12-21T10:00:00.000Z").profile;
    const second = run(first, true, "2026-12-22T10:00:00.000Z");
    expect(second.events).toHaveLength(0);
    expect(second.profile.mastery).toEqual(first.mastery);
    const [b, a] = second.profile.challenges?.attempts ?? [];
    expect(second.profile.xp - first.xp).toBe(b.xp.total - a.xp.total);
    const third = run(second.profile, true, "2026-12-22T11:00:00.000Z");
    expect(third.profile.xp).toBe(second.profile.xp);
  });
});

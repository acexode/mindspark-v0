import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getContentIndex } from "@/lib/content/loader";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { sampleQuestion } from "@/tests/helpers/igcse-questions";

/** A written paper and a practice question through the real actions and the real session store: what is marked, counted and shown, and when. */
const PROFILE_ID = "1b7a2c3d-0000-4000-8000-000000000019";
const SUBJECT = "sec.igcse-mathematics";
const QUESTIONS = ["number.surds", "algebra.factorising", "geometry.similarity"].map((place) => sampleQuestion(place, "w01", { calculator: "no" }));
const [Q1, Q2, Q3] = QUESTIONS.map((q) => q.id) as [string, string, string];

const state = vi.hoisted(() => ({ profile: null as unknown as StudentProfile, events: [] as EvidenceEvent[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/store", () => ({ updateProfile: async (fn: (p: StudentProfile) => StudentProfile) => (state.profile = fn(state.profile)), readProfile: async () => state.profile, currentSessionId: async () => PROFILE_ID }));
vi.mock("@/lib/server/auth", () => ({ currentAccount: async () => ({ profileId: PROFILE_ID }) }));
vi.mock("@/lib/server/evidence/store", () => ({ logEvidence: async (_id: string, events: EvidenceEvent[]) => void state.events.push(...events) }));

const dir = mkdtempSync(path.join(os.tmpdir(), "igcse-actions-"));
vi.stubEnv("MINDSPARK_DATA_DIR", dir);
vi.stubEnv("MINDSPARK_STORE", "file");
const papers = await import("@/features/igcse/server/paper-actions");
const practice = await import("@/features/igcse/server/practice-actions");
const { getIgcsePaper, clearIgcsePapersFor } = await import("@/lib/server/igcse/paper-store");

const index = getContentIndex();
const before = { byId: new Map(index.paperQuestionById), byLesson: new Map(index.paperQuestionsBySubtopicId) };
beforeAll(() => {
  index.paperQuestionById.clear();
  index.paperQuestionsBySubtopicId.clear();
  for (const q of QUESTIONS) {
    index.paperQuestionById.set(q.id, q);
    index.paperQuestionsBySubtopicId.set(q.subtopicId, [q]);
  }
});
afterAll(() => {
  for (const [key, q] of before.byId) index.paperQuestionById.set(key, q);
  for (const [key, q] of before.byLesson) index.paperQuestionsBySubtopicId.set(key, q);
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-25T09:00:00.000Z"));
  state.profile = { ...DEFAULT_STUDENT_PROFILE, educationLevel: "secondary", classLevel: "IGCSE2", selectedSubjectIds: [SUBJECT] };
  state.events = [];
  await clearIgcsePapersFor(PROFILE_ID);
});
afterEach(() => void vi.useRealTimers());

const box = (q: string, label: string) => `${q}/${label}/0`;
const right = (q: string) => ({ [box(q, "a")]: "12", [box(q, "b")]: "20" });
const start = async (kind: "timed" | "print" = "timed") => {
  const started = await papers.startIgcsePaper(SUBJECT, "2", kind);
  if (!started.ok) throw new Error(started.message);
  return started.id;
};
const answersLogged = () => state.events.filter((e) => e.k === "answer").map((e) => [e.q, e.ok]);

describe("a timed paper", () => {
  it("is short from a thin pool, keeps its pace, and one already running is opened again", async () => {
    const id = await start();
    const session = (await getIgcsePaper(PROFILE_ID, id))!;
    expect(session).toMatchObject({ outOf: 18, short: true, minutes: 22 });
    expect(await start()).toBe(id);
  });

  it("marks on handing in, counts only what is decided, then the rest as it is ticked, once each", async () => {
    const id = await start();
    await papers.saveIgcseProgress(id, { ...right(Q1), junk: "1" }, [Q2, "junk"]);
    expect(await getIgcsePaper(PROFILE_ID, id)).toMatchObject({ answers: right(Q1), flagged: [Q2] });
    expect(await papers.submitIgcsePaper(id, { ...right(Q1), [box(Q2, "a")]: "12", [box(Q3, "a")]: "12,5" }, [])).toEqual({ ok: true });
    // Q1 has 5 of 6 whatever is ticked. The other two wait for the student.
    expect(answersLogged()).toEqual([[Q1, true]]);
    expect(state.profile.igcse!.papers[0]).toMatchObject({ paperId: "2", tally: { computer: 7, ticked: 0, outOf: 18, waiting: 2 }, finished: false });
    expect(state.profile.answeredQuestionIds).toEqual({});

    const ticked = await papers.tickIgcseWorking(id, Q2, { [`${Q2}/b`]: [0, 1, 2], [`${Q2}/a`]: [0], [`${Q1}/a`]: [0] });
    expect(ticked).toMatchObject({ ok: true, tally: { computer: 7, ticked: 2 } });
    expect(answersLogged()).toEqual([[Q1, true], [Q2, true]]);
    await papers.tickIgcseWorking(id, Q2, {});
    expect(state.profile.igcse!.papers[0]!.tally.ticked).toBe(0);

    // An answer we could not read is typed again, not lost.
    expect(await papers.retypeIgcseAnswer(id, Q3, "a", { [box(Q3, "a")]: "12,5" })).toMatchObject({ ok: false });
    expect(await papers.retypeIgcseAnswer(id, Q3, "a", { [box(Q3, "a")]: "12" })).toMatchObject({ ok: true, tally: { computer: 9, waiting: 0 }, part: { mark: { verdict: "right" }, scheme: { answer: { latex: "12" } } } });
    expect(await papers.retypeIgcseAnswer(id, Q3, "b", { [box(Q3, "b")]: "20" })).toMatchObject({ ok: false });

    expect(await papers.finishIgcseMarking(id)).toMatchObject({ ok: true, finished: true });
    expect(answersLogged()).toEqual([[Q1, true], [Q2, true], [Q3, false]]);
    expect(await papers.tickIgcseWorking(id, Q3, { [`${Q3}/c`]: [0] })).toMatchObject({ ok: false });
    expect(state.profile.igcse!.papers).toHaveLength(1);
    expect(state.events.filter((e) => e.k === "exam")).toHaveLength(1);
  });

  it("goes by the server's clock: late answers are not taken, the saved ones are marked", async () => {
    const id = await start();
    await papers.saveIgcseProgress(id, right(Q1), []);
    expect(await papers.submitIgcsePaper(id, null, [])).toMatchObject({ ok: false });
    vi.setSystemTime(new Date("2026-12-25T09:30:00.000Z"));
    expect(await papers.saveIgcseProgress(id, right(Q2), [])).toEqual({ ok: false });
    expect(await papers.submitIgcsePaper(id, { ...right(Q1), ...right(Q2) }, [])).toEqual({ ok: true });
    expect(state.profile.igcse!.papers[0]).toMatchObject({ tally: { computer: 5 }, secondsUsed: 22 * 60 });
  });
});

describe("a printed paper", () => {
  it("has no clock, takes answers later, and stops taking them once its mark scheme is open", async () => {
    const id = await start("print");
    vi.setSystemTime(new Date("2026-12-28T09:00:00.000Z"));
    expect(await papers.saveIgcseProgress(id, right(Q1), [])).toEqual({ ok: true });
    expect(await papers.openIgcseScheme(id)).toEqual({ ok: true });
    expect(await papers.saveIgcseProgress(id, right(Q2), [])).toEqual({ ok: false });
    expect(await papers.submitIgcsePaper(id, right(Q1), [])).toMatchObject({ ok: false });
    expect(state.events).toEqual([]);
  });
  it("never opens the mark scheme of a paper still being sat", async () => {
    const id = await start();
    expect(await papers.openIgcseScheme(id)).toEqual({ ok: false });
  });
});

describe("one practice question", () => {
  it("asks for an unreadable answer again without marking or showing anything", async () => {
    const result = await practice.markIgcsePractice(Q1, { [box(Q1, "a")]: "12,5" });
    expect(result).toEqual({ ok: true, retype: { [`${Q1}/a`]: expect.stringContaining("point") } });
    expect(state.profile.igcse).toBeUndefined();
  });

  it("marks, waits for the ticks, and counts once; the first answers stand", async () => {
    const marked = await practice.markIgcsePractice(Q1, { [box(Q1, "a")]: "12", [box(Q1, "b")]: "9" });
    expect(marked).toMatchObject({ ok: true, saved: false, tally: { computer: 2, ticked: 0, outOf: 6 } });
    expect(await practice.markIgcsePractice(Q1, right(Q1))).toMatchObject({ tally: { computer: 2 } });
    expect(answersLogged()).toEqual([]);
    expect(await practice.saveIgcsePractice(Q1, { [`${Q1}/b`]: [0, 1, 2] })).toMatchObject({ ok: true, tally: { computer: 2, ticked: 2 } });
    expect(await practice.saveIgcsePractice(Q1, {})).toMatchObject({ ok: false });
    expect(answersLogged()).toEqual([[Q1, true]]);
    expect(state.profile.igcse).toMatchObject({ questions: { [Q1]: { times: 1, from: "practice", parts: { a: [2, 2], b: [2, 3], c: [0, 1] } } } });
    expect(state.profile.igcse!.open).toBeUndefined();
  });

  it("counts a question left half marked as it stood when the next one is done", async () => {
    await practice.markIgcsePractice(Q1, { [box(Q1, "a")]: "12" });
    await practice.markIgcsePractice(Q2, right(Q2));
    expect(answersLogged()).toEqual([[Q1, false]]);
    expect(state.profile.igcse!.open).toMatchObject({ questionId: Q2 });
  });
});

it("is closed to a student in another class", async () => {
  state.profile = { ...state.profile, classLevel: "SS3" };
  expect(await papers.startIgcsePaper(SUBJECT, "2", "timed")).toMatchObject({ ok: false });
  expect(await practice.markIgcsePractice(Q1, right(Q1))).toMatchObject({ ok: false });
});

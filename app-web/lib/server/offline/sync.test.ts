// @vitest-environment node
import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { given, testDevice } from "@/tests/helpers/offline";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { SYNC_BATCH, type OfflineEvent, type SyncResult } from "@/lib/domain/offline/types";
import type { StudentProfile } from "@/lib/domain/student/types";

vi.mock("server-only", () => ({}));

const { getQuestions, getSubject, getContentIndex } = await import("@/lib/content/loader");
const { filterSubjectForClass } = await import("@/lib/content/class-visibility");
const { DEFAULT_STUDENT_PROFILE } = await import("@/lib/domain/student/types");
const { studyStreak } = await import("@/lib/domain/student/activity");
const { profileSchema } = await import("@/lib/domain/portable/profile-schema");
const { readEvidence } = await import("@/lib/server/evidence/store");
const { eraseLearningData } = await import("@/lib/server/erasure");
const { readProfileById, writeProfileById } = await import("@/lib/server/profile/store");
const { applyAnswer } = await import("@/lib/server/practice/answer");
const { MAX_DEVICES, syncOffline } = await import("./sync");
const { ownerCode } = await import("./owner");

vi.setConfig({ testTimeout: 60_000 });

/** Any secondary subject with three topics of plenty of questions for an SS2 student: which one does not matter. */
const subject = getContentIndex().subjects.map((s) => filterSubjectForClass(s, "SS2")).find((s) => s.level === "secondary" && s.topics.length >= 4 && [...s.topics].sort((a, b) => a.order - b.order).slice(0, 3).every((t) => mcqs(t.id).length >= 24))!;
const topics = [...subject.topics].sort((a, b) => a.order - b.order);

function mcqs(topicId: string) {
  const topic = filterSubjectForClass(getSubject(topicId.split(".").slice(0, 2).join("."))!, "SS2").topics.find((t) => t.id === topicId);
  return (topic?.subtopics ?? []).flatMap((s) => getQuestions(s.id)).filter((question) => question.type === "mcq");
}

const now = new Date("2026-12-25T12:00:00.000Z");
const today = "2026-12-25T10:00:00.000Z";

async function student(extra: Partial<StudentProfile> = {}): Promise<string> {
  const id = randomUUID();
  await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, preferredName: "Tolu", classLevel: "SS2", onboarded: true, ...extra });
  return id;
}

const practice = (topicId: string, right: number, wrong: number, session: string) =>
  mcqs(topicId)
    .slice(0, right + wrong)
    .map((question, i) => ({ k: "answer" as const, q: question.id, ...given(question, i < right), src: "practice" as const, session }));

async function send(id: string, body: unknown, at = now): Promise<SyncResult> {
  const outcome = await syncOffline(id, body, at);
  if (!outcome.ok) throw new Error(outcome.reason);
  return outcome.result;
}

describe.each(STORE_MODES)("answers from a device that was offline (%s)", (mode) => {
  useStoreMode(mode);

  it("counts them once, however often they are sent", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const batch = device.batch(device.stamp(practice(topics[0]!.id, 6, 4, "s1"), today));

    const first = await send(id, batch);
    expect(first).toMatchObject({ upTo: 10, answers: 10, correct: 6, skipped: 0 });
    const after = await readProfileById(id);
    expect(after?.xp).toBe(first.xp);
    expect(after?.activity["2026-12-25"]).toMatchObject({ answered: 10, correct: 6 });
    expect(after?.mistakes?.items).toHaveLength(4);

    expect(await send(id, batch)).toMatchObject({ upTo: 10, answers: 0, xp: 0, skipped: 0 });
    expect((await readProfileById(id))?.xp).toBe(first.xp);
    expect(await readEvidence(id, { kinds: ["answer"] })).toHaveLength(10);
  });

  it("counts them once when two tabs send the same batch at the same moment", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const batch = device.batch(device.stamp(practice(topics[0]!.id, 10, 0, "s1"), today));
    const results = await Promise.all([send(id, batch), send(id, batch), send(id, batch)]);
    expect(results.map((r) => r.answers).sort((a, b) => a - b)).toEqual([0, 0, 10]);
    expect(Object.values((await readProfileById(id))!.mastery).reduce((sum, r) => sum + r.evidenceCount, 0)).toBe(10);
    expect(await readEvidence(id, { kinds: ["answer"] })).toHaveLength(10);
  });

  it("gives an answer the same worth as one given online", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const [question] = mcqs(topics[0]!.id);
    await send(id, device.batch(device.stamp([{ k: "answer", q: question!.id, ...given(question!, true), src: "practice", conf: 1 }], today)));
    const { offline, ...synced } = (await readProfileById(id))!;
    const online = applyAnswer({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Tolu", classLevel: "SS2", onboarded: true }, question!, { correct: true, confidence: 1, at: new Date(today) }).profile;
    expect(synced).toEqual(online);
    expect(offline?.devices[device.id]).toEqual({ seq: 1, seenAt: now.toISOString() });
  });

  it("puts work on the day it was done, so days offline keep the streak", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const [a, b, c] = mcqs(topics[0]!.id);
    const on = (question: typeof a, at: string) => device.stamp([{ k: "answer", q: question!.id, ...given(question!, true), src: "practice" }], at);
    // 23:30 UTC on the 23rd is already the 24th in Lagos.
    await send(id, device.batch([...on(a, "2026-12-23T09:00:00.000Z"), ...on(b, "2026-12-23T23:30:00.000Z"), ...on(c, today)]));
    const profile = (await readProfileById(id))!;
    expect(Object.keys(profile.activity).sort()).toEqual(["2026-12-23", "2026-12-24", "2026-12-25"]);
    expect(studyStreak(profile.activity, "2026-12-25")).toBe(3);
    expect((await readEvidence(id)).map((e) => e.at)).toEqual(["2026-12-23T09:00:00.000Z", "2026-12-23T23:30:00.000Z", today]);
  });

  it("never moves anything backwards when newer work was done elsewhere", async () => {
    const [first, second] = topics[0]!.subtopics;
    const [question] = mcqs(topics[0]!.id);
    const newer = "2026-12-25T11:00:00.000Z";
    const id = await student({
      lastVisited: { [subject.id]: second!.id },
      visitedSubtopicIds: { [second!.id]: newer, [first!.id]: newer },
      lastStudiedAt: { [subject.id]: newer },
      lastActiveDate: "2026-12-25",
      mastery: { [question!.subtopicId]: { subtopicId: question!.subtopicId, score: 20, state: "exploring", evidenceCount: 2, lastPractisedAt: newer } },
      mistakes: { items: [{ questionId: question!.id, addedOn: "2026-12-25", dueOn: "2026-12-26", rightInARow: 0, misses: 1 }], cleared: 0 },
    });
    const device = testDevice(ownerCode(id));
    await send(id, device.batch(device.stamp([{ k: "lesson", sub: first!.id }, { k: "answer", q: question!.id, ...given(question!, true), src: "practice" }], "2026-12-22T10:00:00.000Z")));
    const profile = (await readProfileById(id))!;
    expect(profile.lastVisited[subject.id]).toBe(second!.id);
    expect(profile.visitedSubtopicIds[first!.id]).toBe(newer);
    expect(profile.lastActiveDate).toBe("2026-12-25");
    expect(profile.mastery[question!.subtopicId]).toMatchObject({ evidenceCount: 3, lastPractisedAt: newer });
    // Right three days before it was missed says nothing about the miss.
    expect(profile.mistakes?.items[0]).toMatchObject({ rightInARow: 0, dueOn: "2026-12-26" });
    expect(profile.activity["2026-12-22"]).toMatchObject({ answered: 1, lessons: 1 });
  });

  it("opens the next topic from a whole-topic practice, even one that arrives in two goes", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const [one, two, three] = topics;
    const events = device.stamp([...practice(one!.id, 5, 5, "s1"), { k: "finished", topic: one!.id, session: "s1" }], today);
    expect((await send(id, device.batch(events.slice(0, 6)))).opened).toEqual([]);
    expect((await readProfileById(id))?.offline?.devices[device.id]?.sessions?.s1).toBeDefined();

    const rest = await send(id, device.batch(events.slice(6)));
    const profile = (await readProfileById(id))!;
    expect(profile.topicPracticeBest[one!.id]).toBe(50);
    expect(profile.offline?.devices[device.id]?.sessions).toBeUndefined();
    expect(rest.opened).toEqual([two!.name]);

    // Work in the topic just opened counts; the one after it is still locked.
    const next = await send(id, device.batch(device.stamp([...practice(two!.id, 1, 0, "s2"), ...practice(three!.id, 1, 0, "s3")], today)));
    expect(next).toMatchObject({ answers: 1, skipped: 1, opened: [] });
  });

  it("does not open a topic from a practice too short, from somebody's claim, or from another topic's answers", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const [one, two] = topics;
    const result = await send(
      id,
      device.batch(
        device.stamp(
          [
            ...practice(one!.id, 3, 0, "short"),
            { k: "finished", topic: one!.id, session: "short" },
            { k: "finished", topic: one!.id, session: "never happened" },
            { k: "finished", topic: two!.id, session: "never happened" },
          ],
          today,
        ),
      ),
    );
    expect(result).toMatchObject({ answers: 3, skipped: 2, opened: [] });
    expect((await readProfileById(id))?.topicPracticeBest).toEqual({});
  });

  it("takes one answer to a question in a practice, and one from a button pressed twice", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const [a, b] = mcqs(topics[0]!.id);
    const minute = (m: number) => `2026-12-25T10:${String(m).padStart(2, "0")}:00.000Z`;
    const inPractice = Array.from({ length: 10 }, (_, i) => device.stamp([{ k: "answer", q: a!.id, ...given(a!, i > 0), src: "practice", session: "s1" }], minute(i))).flat();
    const twice = device.stamp([{ k: "answer", q: b!.id, ...given(b!, true), src: "lesson" }, { k: "answer", q: b!.id, ...given(b!, true), src: "lesson" }], minute(20));
    expect(await send(id, device.batch([...inPractice, ...twice]))).toMatchObject({ answers: 2, correct: 1, skipped: 0 });
  });

  it("passes over what it cannot use and never gets stuck on it", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const [good] = mcqs(topics[0]!.id);
    const answer = { k: "answer" as const, src: "practice" as const };
    const events: unknown[] = [
      ...device.stamp(
        [
          { ...answer, q: "sec.gone.topic.lesson.q001", opt: "a" },
          { ...answer, q: good!.id },
          { ...answer, q: good!.id, opt: "h" },
          { k: "lesson", sub: "sec.gone.topic.lesson" },
        ],
        today,
      ),
      { seq: 5, at: "yesterday", k: "answer", q: good!.id, opt: "a", src: "practice" },
      { seq: 6, at: today, k: "somethingNew" },
      "rubbish",
      { seq: 9, at: today, k: "answer", q: good!.id, ...given(good!, true), src: "practice" },
    ];
    expect(await send(id, { owner: ownerCode(id), device: device.id, events: events.reverse() })).toMatchObject({ upTo: 9, answers: 1, skipped: 7 });
  });

  it("refuses another student's answers, a stranger's and an oversized batch, changing nothing", async () => {
    const id = await student();
    const other = await student();
    const device = testDevice(ownerCode(other));
    const batch = device.batch(device.stamp(practice(topics[0]!.id, 2, 0, "s"), today));
    expect(await syncOffline(id, batch, now)).toEqual({ ok: false, reason: "other-owner" });
    expect(await syncOffline(id, { ...batch, owner: ownerCode(id), events: Array.from({ length: SYNC_BATCH + 1 }, () => ({})) }, now)).toEqual({ ok: false, reason: "invalid" });
    expect((await readProfileById(id))?.offline).toBeUndefined();
    const nobody = randomUUID();
    expect(await syncOffline(nobody, { ...batch, owner: ownerCode(nobody) }, now)).toEqual({ ok: false, reason: "signed-out" });
    expect(await readProfileById(nobody)).toBeNull();
  });

  it("keeps the days of a long queue that arrives in several goes", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const sub = topics[0]!.subtopics[0]!.id;
    const visits = (n: number, at: string) => device.stamp(Array.from({ length: n }, () => ({ k: "lesson" as const, sub })), at);
    const queue: OfflineEvent[] = [...visits(SYNC_BATCH, "2026-12-22T10:00:00.000Z"), ...visits(5, "2026-12-23T10:00:00.000Z")];
    await send(id, device.batch(queue.slice(0, SYNC_BATCH)));
    await send(id, device.batch(queue.slice(SYNC_BATCH)));
    expect((await readProfileById(id))?.activity).toMatchObject({ "2026-12-22": { lessons: SYNC_BATCH }, "2026-12-23": { lessons: 5 } });
    // Everything has arrived, so nothing can be dated from before now any more.
    await send(id, device.batch(visits(1, "2026-12-20T10:00:00.000Z")), new Date("2026-12-26T12:00:00.000Z"));
    expect(Object.keys((await readProfileById(id))!.activity)).not.toContain("2026-12-20");
  });

  it("puts a clock that is years wrong right", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id));
    const batch = device.batch(device.stamp([{ k: "lesson", sub: topics[0]!.subtopics[0]!.id }], "2015-01-01T00:00:00.000Z"), { clock: "2015-01-02T00:00:00.000Z" });
    await send(id, batch);
    expect(Object.keys((await readProfileById(id))!.activity)).toEqual(["2026-12-24"]);
  });

  it("remembers ten devices, dropping the one not heard from for longest", async () => {
    const id = await student();
    const devices = Array.from({ length: MAX_DEVICES + 1 }, () => testDevice(ownerCode(id)));
    for (const [i, device] of devices.entries()) await send(id, device.batch([]), new Date(now.getTime() + i * 1000));
    const kept = Object.keys((await readProfileById(id))!.offline!.devices);
    expect(kept).toHaveLength(MAX_DEVICES);
    expect(kept).not.toContain(devices[0]!.id);
  });

  it("leaves the device counts out of the export, and drops them when the student starts again", async () => {
    const id = await student();
    const device = testDevice(ownerCode(id), 40);
    await send(id, device.batch(device.stamp([{ k: "lesson", sub: topics[0]!.subtopics[0]!.id }], today)));
    expect(profileSchema.parse(await readProfileById(id))).not.toHaveProperty("offline");

    await eraseLearningData(id);
    const late = device.batch(device.stamp([{ k: "lesson", sub: topics[0]!.subtopics[0]!.id }], today));
    // Until the student has set up again there is nobody to count it for: the device keeps it.
    expect(await syncOffline(id, late, now)).toEqual({ ok: false, reason: "signed-out" });
    await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, classLevel: "SS2", onboarded: true });
    expect(await send(id, late)).toMatchObject({ upTo: 42, lessons: 1 });
    expect(await send(id, late)).toMatchObject({ upTo: 42, lessons: 0 });
  });
});

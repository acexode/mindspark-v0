import { describe, expect, it } from "vitest";
import { CHECKPOINT_ANSWERS, checkpointScore } from "./checkpoint";
import { clockSkew, earliestFor, eventTime, FIRST_CONTACT_DAYS } from "./clock";
import { gradePackQuestion, isAnswered } from "./grade";
import { subtopicOf, topicOf } from "./ids";
import type { PackQuestion } from "./types";

const now = new Date("2026-12-25T12:00:00.000Z");
const q = (n: number, sub = "one") => `sec.x.topic.${sub}.q${String(n).padStart(3, "0")}`;
const answers = (n: number, right: number, sub?: string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [q(i + 1, sub), i < right]));

describe("ids", () => {
  it("reads the lesson and the topic from a question id", () => {
    expect(subtopicOf(q(1))).toBe("sec.x.topic.one");
    expect(topicOf(q(1))).toBe("sec.x.topic");
  });
});

describe("the score of a whole-topic practice", () => {
  const plenty = () => 50;
  it("is the share of different questions got right", () => {
    expect(checkpointScore("sec.x.topic", answers(10, 5), plenty)).toBe(50);
    expect(checkpointScore("sec.x.topic", answers(CHECKPOINT_ANSWERS, 1), plenty)).toBe(13);
  });
  it("says nothing about a practice too short to mean anything", () => {
    expect(checkpointScore("sec.x.topic", {}, plenty)).toBeNull();
    expect(checkpointScore("sec.x.topic", answers(CHECKPOINT_ANSWERS - 1, 7), plenty)).toBeNull();
  });
  it("accepts a short one when the lessons practised hold no more", () => {
    expect(checkpointScore("sec.x.topic", answers(3, 3), () => 3)).toBe(100);
    expect(checkpointScore("sec.x.topic", { ...answers(3, 3), ...answers(1, 1, "two") }, () => 3)).toBeNull();
  });
  it("leaves out questions from another topic", () => {
    expect(checkpointScore("sec.x.other", answers(10, 10), plenty)).toBeNull();
  });
});

describe("the device's clock", () => {
  it("is left alone when a minute out, and put right when it is years out", () => {
    expect(clockSkew("2026-12-25T11:59:00.000Z", now)).toBe(0);
    expect(clockSkew(undefined, now)).toBe(0);
    const skew = clockSkew("2019-01-01T00:10:00.000Z", now);
    expect(eventTime("2019-01-01T00:00:00.000Z", skew, earliestFor(undefined, now), now).toISOString()).toBe("2026-12-25T11:50:00.000Z");
  });
  it("never gives a time from the future, or from before the device last spoke to us", () => {
    const device = { seq: 4, seenAt: "2026-12-24T08:00:00.000Z" };
    const earliest = earliestFor(device, now);
    expect(eventTime("2031-01-01T00:00:00.000Z", 0, earliest, now)).toEqual(now);
    expect(eventTime("2026-12-01T00:00:00.000Z", 0, earliest, now).toISOString()).toBe(device.seenAt);
    expect(eventTime("2026-12-24T20:00:00.000Z", 0, earliest, now).toISOString()).toBe("2026-12-24T20:00:00.000Z");
  });
  it("starts from the last event taken while a long queue is arriving", () => {
    expect(earliestFor({ seq: 1, seenAt: now.toISOString(), from: "2026-12-20T00:00:00.000Z" }, now).toISOString()).toBe("2026-12-20T00:00:00.000Z");
  });
  it("goes back a month at most for a device we have never heard from", () => {
    expect(now.getTime() - earliestFor(undefined, now).getTime()).toBe(FIRST_CONTACT_DAYS * 86_400_000);
    expect(earliestFor({ seq: 1, seenAt: "nonsense" }, now).getTime()).toBe(now.getTime() - FIRST_CONTACT_DAYS * 86_400_000);
  });
});

describe("marking on the device", () => {
  const mcq = { id: q(1), type: "mcq", options: [{ id: "a", text: "1" }, { id: "b", text: "2" }], correctOptionId: "b", explanation: "" } as unknown as PackQuestion;
  const numeric = { id: q(2), type: "numeric", correctValue: 0, tolerance: 0.1, explanation: "" } as unknown as PackQuestion;
  it("uses the server's rules", () => {
    expect(gradePackQuestion(mcq, { opt: "b" }).correct).toBe(true);
    expect(gradePackQuestion(mcq, { opt: "a" }).correct).toBe(false);
    expect(gradePackQuestion(numeric, { value: "0.05" }).correct).toBe(true);
  });
  it("knows a blank from an answer", () => {
    expect(isAnswered(mcq, {})).toBe(false);
    expect(isAnswered(mcq, { opt: "f" })).toBe(false);
    expect(isAnswered(numeric, { value: "  " })).toBe(false);
    expect(isAnswered(numeric, { value: "0" })).toBe(true);
  });
});

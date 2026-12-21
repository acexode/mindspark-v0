import { describe, expect, it } from "vitest";
import { answerEvent, belongsToSubject, filterEvents, parseLog, serialiseEvent } from "./log";
import type { EvidenceEvent, EvidenceQuery } from "./types";

const SUB = "sec.mathematics.algebra.linear-equations";
const answer: EvidenceEvent = { k: "answer", at: "2026-01-01T10:00:00.000Z", q: `${SUB}.q001`, sub: SUB, ok: true, opt: "b", src: "practice" };
const lesson: EvidenceEvent = { k: "lesson", at: "2026-02-01T10:00:00.000Z", sub: "sec.physics.motion.speed" };
const exam: EvidenceEvent = { k: "exam", at: "2026-03-01T10:00:00.000Z", session: "mock-1", kind: "utme-full" };
const misconception: EvidenceEvent = { k: "misconception", at: "2026-04-01T10:00:00.000Z", id: "sec.mathematics.mc.sign-flip", status: "suspected" };
const ALL = [answer, lesson, exam, misconception];

describe("serialiseEvent / parseLog", () => {
  it("round-trips every event as one line each", () => {
    const text = ALL.map(serialiseEvent).join("");
    expect(text.split("\n").filter(Boolean)).toHaveLength(ALL.length);
    expect(parseLog(text)).toEqual({ events: ALL, corrupt: [] });
  });

  it("with a query, drops lines outside its time and kinds before validating them, and still reports bad lines inside", () => {
    const text = `${ALL.map(serialiseEvent).join("")}{"k":"answer","at":"2026-05-01T00:00:00Z"}\n`;
    expect(parseLog(text, { since: "2026-02-01T00:00:00.000Z" })).toEqual({ events: [lesson, exam, misconception], corrupt: [5] });
    expect(parseLog(text, { kinds: ["lesson", "exam"] })).toEqual({ events: [lesson, exam], corrupt: [] });
  });

  it("refuses to serialise an event that does not match the schema", () => {
    expect(() => serialiseEvent({ ...answer, opt: "not-an-option" } as EvidenceEvent)).toThrow();
  });

  it.each([
    ["half a line", '{"k":"answer","at":"2026'],
    ["an unknown kind", '{"k":"mystery","at":"2026-01-01T00:00:00Z"}'],
    ["a known kind with a field missing", '{"k":"answer","at":"2026-01-01T00:00:00Z","q":"x","ok":true,"src":"quiz"}'],
    ["plain text", "hello"],
  ])("skips and reports %s without losing the lines around it", (_label, bad) => {
    const text = `${serialiseEvent(answer)}${bad}\n\n${serialiseEvent(lesson)}`;
    expect(parseLog(text)).toEqual({ events: [answer, lesson], corrupt: [2] });
  });
});

describe("filterEvents", () => {
  it.each<[string, EvidenceQuery, EvidenceEvent[]]>([
    ["no query", {}, ALL],
    ["since", { since: "2026-02-01T10:00:00.000Z" }, [lesson, exam, misconception]],
    ["kinds", { kinds: ["answer", "exam"] }, [answer, exam]],
    ["subject (subtopic and catalogue ids; exam has none)", { subjectId: "sec.mathematics" }, [answer, misconception]],
    ["all three", { since: "2026-01-02T00:00:00.000Z", kinds: ["lesson", "answer"], subjectId: "sec.physics" }, [lesson]],
  ])("%s", (_label, query, expected) => {
    expect(filterEvents(ALL, query)).toEqual(expected);
  });

  it("matches a subject by whole segment, not by string prefix", () => {
    expect(belongsToSubject(answer, "sec.math")).toBe(false);
  });
});

describe("answerEvent", () => {
  const base = { questionId: `${SUB}.q001`, subtopicId: SUB, correct: false, src: "lesson" as const, at: new Date("2026-05-05T00:00:00Z") };

  it.each([
    ["keeps a real option id", { optionId: "c" }, { opt: "c" }],
    ["drops a typed value or blank", { optionId: undefined }, {}],
    ["drops something that is not an option id", { optionId: "<script>" }, {}],
    ["rounds and keeps time", { ms: 1234.6 }, { ms: 1235 }],
    ["drops negative or junk time", { ms: -5, hints: "x", tries: Number.NaN }, {}],
    ["caps absurd time at six hours", { ms: 1e12 }, { ms: 6 * 60 * 60 * 1000 }],
    ["keeps hints and tries above zero", { hints: 2, tries: 3 }, { hints: 2, tries: 3 }],
  ])("%s", (_label, extra, expected) => {
    expect(answerEvent({ ...base, ...extra })).toEqual({
      k: "answer",
      at: "2026-05-05T00:00:00.000Z",
      q: base.questionId,
      sub: SUB,
      ok: false,
      src: "lesson",
      ...expected,
    });
  });
});

import { describe, expect, it } from "vitest";
import { canPlace, expectedQuestions, MAX_QUESTIONS, MIN_QUESTIONS, nextStop, STOP_IF_NONE_RIGHT } from "./check";
import { firstStop, looksLikeGuessing, placeAll, resultOf } from "./place";
import { offerFor, pastIds, placedPastIds, readPlacement, sittingFor } from "./state";
import { listOf, reasonFor, toneOf } from "./words";
import type { PlacementAnswer, PlacementOutcome, PlacementTrack } from "./types";

/** "a:2,2,1,0" is a track of four stops a0..a3, bands -2, -2, -1 and 0. A trailing x on a stop means no questions, a trailing p a passage. */
function track(spec: string): PlacementTrack {
  const [name, stops] = spec.split(":") as [string, string];
  return {
    topicId: name,
    topicName: name.toUpperCase(),
    stops: stops.split(",").map((s, i) => ({ subtopicId: `${name}${i}`, name: `${name}${i}`, band: 0 - parseInt(s, 10), askable: !s.endsWith("x"), ...(s.endsWith("p") ? { passage: true } : {}) })),
  };
}
const answer = (sub: string, outcome: PlacementOutcome = "right"): PlacementAnswer => ({ q: `${sub}.q`, sub, outcome });

function sit(tracks: PlacementTrack[], respond: (sub: string, band: number) => PlacementOutcome): PlacementAnswer[] {
  const answers: PlacementAnswer[] = [];
  for (let next = nextStop(tracks, answers); next; next = nextStop(tracks, answers)) {
    expect(answers.some((a) => a.sub === next!.stop.subtopicId)).toBe(false);
    answers.push(answer(next.stop.subtopicId, respond(next.stop.subtopicId, next.stop.band)));
  }
  return answers;
}

const JSS3 = ["a:2,2,2,1,1", "b:2,2,1,1,0", "c:2,1,1,0,0", "d:2,2,1,0", "e:2,1,0", "f:2,1,1"].map(track);

describe("which question comes next", () => {
  it("starts at the end of the class before, topic by topic", () => {
    expect(nextStop(JSS3, [])?.stop.subtopicId).toBe("a4");
    expect(nextStop(JSS3, [answer("a4")])?.stop.subtopicId).toBe("b3");
  });

  it("goes lower on the next topic after two misses in a row, and back up after a right answer", () => {
    const missed = [answer("a4", "wrong"), answer("b3", "not-learnt")];
    expect(nextStop(JSS3, missed)?.stop.subtopicId).toBe("c0");
    expect(nextStop(JSS3, [...missed, answer("c0")])?.stop.subtopicId).toBe("d2");
  });

  it("steps up after a right answer and down to the class before that after a miss, misses first", () => {
    const round = [answer("a4"), answer("b3"), answer("c2", "wrong"), answer("d2"), answer("e1"), answer("f2")];
    expect(nextStop(JSS3, round)?.stop.subtopicId).toBe("c0");
    expect(nextStop(JSS3, [...round, answer("c0")])?.stop.subtopicId).toBe("b4");
  });

  it("goes halfway back when the miss was already in the first class", () => {
    const jss2 = ["a:1,1,1,1,1,1,0", "b:1", "c:1"].map(track);
    const answers = [answer("a5", "wrong"), answer("b0"), answer("c0")];
    expect(nextStop(jss2, answers)?.stop.subtopicId).toBe("a2");
  });

  it("asks nothing on a topic that is new this year, or a stop with no questions", () => {
    const tracks = ["a:0,0", "b:2,1x", "c:1x,1x"].map(track);
    expect(nextStop(tracks, [])?.stop.subtopicId).toBe("b0");
    expect(sit(tracks, () => "right").map((a) => a.sub)).toEqual(["b0"]);
  });

  it("stays between the shortest and the longest check", () => {
    for (const respond of [() => "right" as const, (_: string, band: number) => (band < -1 ? "right" : "wrong") as PlacementOutcome, (_: string, band: number) => (band < 0 ? "right" : "not-learnt") as PlacementOutcome]) {
      const count = sit(JSS3, respond).length;
      expect(count).toBeGreaterThanOrEqual(MIN_QUESTIONS);
      expect(count).toBeLessThanOrEqual(MAX_QUESTIONS);
    }
  });

  it("stops early when nothing is right: more would only discourage", () => {
    expect(sit(JSS3, () => "wrong")).toHaveLength(STOP_IF_NONE_RIGHT);
    expect(sit(JSS3, () => "not-learnt")).toHaveLength(STOP_IF_NONE_RIGHT);
  });

  it("spends spare questions on topics resting on one right answer", () => {
    const tracks = ["a:2,1", "b:2,1", "c:2,1"].map(track);
    expect(sit(tracks, () => "right").map((a) => a.sub)).toEqual(["a1", "b1", "c1", "a0", "b0", "c0"]);
  });

  it("has no check for a subject too thin to say anything", () => {
    expect(canPlace(JSS3)).toBe(true);
    expect(canPlace(["a:1,1,1,1,1", "b:1,1,1,1,1"].map(track))).toBe(false);
    expect(canPlace(["a:1", "b:1", "c:1"].map(track))).toBe(false);
    expect(canPlace(["a:0,0,0", "b:0,0,0", "c:0,0,0"].map(track))).toBe(false);
    expect(expectedQuestions(JSS3)).toBe(12);
  });
});

describe("a passage", () => {
  const tracks = ["a:2,1", "b:2,1", "r:2p,2,1p,0p", "c:2,1", "d:2,1"].map(track);
  const before = [answer("a1"), answer("b1")];
  const next = (...rest: PlacementAnswer[]) => nextStop(tracks, [...before, ...rest])?.stop.subtopicId;

  it("comes at the end of the class before, and keeps its questions together until two agree", () => {
    expect(next()).toBe("r2");
    expect(next(answer("r2"))).toBe("r2");
    expect(next(answer("r2"), answer("r2"))).toBe("c1");
    expect(next(answer("r2"), answer("r2", "wrong"))).toBe("r2");
    expect(next(answer("r2"), answer("r2", "wrong"), answer("r2"))).toBe("c1");
    expect(next(answer("r2", "wrong"), answer("r2", "wrong"))).toBe("c1");
  });

  it("is let go at once when they say it is new, and is an earlier one after two topics missed", () => {
    expect(next(answer("r2", "not-learnt"))).toBe("c1");
    expect(nextStop(tracks, [answer("a1", "wrong"), answer("b1", "wrong")])?.stop.subtopicId).toBe("r0");
  });

  it("is read once: other passage lessons are not asked about", () => {
    for (const outcome of ["right", "wrong", "not-learnt"] as const) {
      const answers: PlacementAnswer[] = [];
      for (let n = nextStop(tracks, answers); n; n = nextStop(tracks, answers)) answers.push(answer(n.stop.subtopicId, n.stop.subtopicId.startsWith("r") ? outcome : "right"));
      expect(new Set(answers.map((a) => a.sub).filter((s) => ["r0", "r2", "r3"].includes(s))).size).toBe(1);
      expect(answers.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    }
  });

  it("is not begun when it cannot be finished", () => {
    const filled = Array.from({ length: MAX_QUESTIONS - 2 }, (_, i) => answer(`z${i}`));
    expect(nextStop(["r:1p", "a:1"].map(track), filled)?.stop.subtopicId).toBe("a0");
  });

  it("alone passes a reading lesson: being right beside it is not enough", () => {
    const place = (answers: PlacementAnswer[]) => placeAll(tracks, answers).find((p) => p.track.topicId === "r")!;
    expect(place([answer("r2"), answer("r2")])).toMatchObject({ start: 3 });
    const missed = [answer("a1"), answer("r2", "wrong"), answer("r2", "wrong"), answer("r1")];
    expect(place(missed)).toMatchObject({ start: 0, reason: "reading" });
    expect(reasonFor(place(missed), missed)).toBe("You were right on r1. Answering from a passage needs another look, so we start at r0.");
    expect(place([answer("r0"), answer("r0", "wrong"), answer("r0"), answer("r1")])).toMatchObject({ start: 2 });
  });
});

describe("where the student starts", () => {
  const starts = (answers: PlacementAnswer[], tracks = JSS3) => Object.fromEntries(placeAll(tracks, answers).map((p) => [p.track.topicId, p.track.stops[p.start]?.subtopicId ?? null]));

  it("all right: past earlier classes, and past only the lessons of this class they answered", () => {
    const tracks = JSS3.map((t) => (t.topicId === "c" ? track("c:2,1,1,0,0,0,0,0") : t));
    const answers = sit(tracks, () => "right");
    expect(starts(answers, tracks)).toEqual({ a: null, b: null, c: "c6", d: null, e: null, f: null });
    expect(answers.map((a) => a.sub)).toEqual(expect.arrayContaining(["c3", "c4", "c5"]));
    expect(firstStop(placeAll(tracks, answers))?.stop.subtopicId).toBe("c6");
  });

  it("all wrong or all new: the beginning of everything, and only the usual topic open", () => {
    for (const outcome of ["wrong", "not-learnt"] as const) {
      const result = resultOf(JSS3, sit(JSS3, () => outcome), "JSS3", "2026-12-23T10:00:00.000Z");
      expect(result.pastSubtopicIds).toEqual([]);
      expect(result.openTopicIds).toEqual([]);
    }
  });

  it("knows the class before: starts each topic at this year's work", () => {
    expect(starts(sit(JSS3, (_, band) => (band < 0 ? "right" : "not-learnt")))).toEqual({ a: null, b: "b4", c: "c3", d: "d3", e: "e2", f: null });
  });

  it("knows two classes back: starts at last year's work", () => {
    expect(starts(sit(JSS3, (_, band) => (band < -1 ? "right" : "not-learnt")))).toEqual({ a: "a3", b: "b2", c: "c1", d: "d2", e: "e1", f: "f1" });
  });

  it("never starts past a subtopic they missed, even with later work right", () => {
    const [place] = placeAll([track("a:2,1,1")], [answer("a2"), answer("a1", "wrong")]);
    expect(place).toMatchObject({ start: 1, reason: "gap" });
    expect(reasonFor(place!, [])).toBe("You were right on a2. a1 comes before it and needs another look, so we start there.");
  });

  it("never skips an unasked lesson of this class because a later one was right", () => {
    expect(placeAll([track("a:1,0x,0")], [answer("a0"), answer("a2")])[0]!.start).toBe(1);
  });

  it("does not rely on a lone right answer from someone who looks to be guessing", () => {
    const lucky = [answer("a4"), answer("b3", "wrong"), answer("c2", "wrong"), answer("d2", "wrong"), answer("e1", "wrong")];
    expect(looksLikeGuessing(lucky)).toBe(true);
    expect(placeAll(JSS3, lucky)[0]).toMatchObject({ start: 0, reason: "unsure" });
  });

  it("does not take owning up for guessing", () => {
    const honest = [answer("a4"), ...["b3", "c2", "d2", "e1", "f2"].map((s) => answer(s, "not-learnt"))];
    expect(looksLikeGuessing(honest)).toBe(false);
    expect(placeAll(JSS3, honest)[0]!.start).toBe(5);
  });

  it("opens every topic up to the furthest one they are part-way into, and the next", () => {
    const result = resultOf(JSS3, [answer("a4", "wrong"), answer("a2", "wrong"), answer("c2")], "JSS3", "2026-12-23T10:00:00.000Z");
    expect(result.openTopicIds).toEqual(["a", "b", "c", "d"]);
    expect(result.pastSubtopicIds).toEqual(["c0", "c1", "c2"]);
  });
});

describe("the words", () => {
  const only = (spec: string, answers: PlacementAnswer[]) => reasonFor(placeAll([track(spec)], answers)[0]!, answers);

  it("names what they got right and where that puts them", () => {
    expect(only("a:2,1,0", [answer("a1"), answer("a0")])).toBe("You were right on a0 and a1, so we start you at a2.");
    expect(only("a:2,1,0", [answer("a1"), answer("a2", "not-learnt")])).toBe("You were right on a1, so we start you at a2. You told us it is new to you.");
    expect(only("a:2,1", [answer("a1")])).toMatch(/^You were right on a1, so nothing here has to come first/);
    expect(only("a:0,0", [])).toBe("This topic is new this year, so everyone starts at a0.");
    expect(only("a:1,1", [answer("a1", "wrong")])).toBe("We start with a0. The rest of the topic is built on it.");
    expect(only("a:1,1", [answer("a1", "not-learnt")])).toMatch(/^You told us this is new to you/);
    expect(listOf(["x", "y", "z"])).toBe("x, y and z");
  });

  it("never says pass, fail, weak, behind or score", () => {
    const patterns: PlacementOutcome[][] = [["right", "right"], ["wrong", "right"], ["not-learnt", "wrong"], ["right", "wrong"]];
    for (const [i, pattern] of patterns.entries()) {
      const answers = sit(JSS3, (_, band) => pattern[(-band + i) % 2]!);
      for (const p of placeAll(JSS3, answers)) expect(reasonFor(p, answers)).not.toMatch(/\b(pass|passed|fail|failed|weak|behind|score|poor|low)\b/i);
    }
  });

  it("greets by where they start, not how they did", () => {
    expect(toneOf(placeAll(JSS3, sit(JSS3, () => "wrong")))).toBe("beginning");
    expect(toneOf(placeAll(JSS3, sit(JSS3, (_, b) => (b < -1 ? "right" : "wrong"))))).toBe("partway");
    expect(toneOf(placeAll(JSS3, sit(JSS3, (_, b) => (b < 0 ? "right" : "wrong"))))).toBe("ahead");
  });
});

describe("the stored state", () => {
  const at = "2026-12-23T10:00:00.000Z";
  const result = { at, classLevel: "JSS2", answers: [], pastSubtopicIds: ["s.a", "s.b"], openTopicIds: ["s"] };
  const fresh = { classLevel: "JSS2", practisedSubtopics: 0, clearedTopics: 0 };

  it("offers the check once per class to students new to the subject", () => {
    expect(offerFor(undefined, fresh)).toBe("offer");
    expect(offerFor(undefined, { ...fresh, practisedSubtopics: 3 })).toBeNull();
    expect(offerFor(undefined, { ...fresh, clearedTopics: 1 })).toBeNull();
    for (const classLevel of ["JSS1", "SS1", "SS3", "Year1"]) expect(offerFor(undefined, { ...fresh, classLevel })).toBeNull();
    expect(offerFor({ declined: { classLevel: "JSS2", at } }, fresh)).toBeNull();
    expect(offerFor({ result }, fresh)).toBeNull();
    // Moved up a class with little done: worth asking again.
    expect(offerFor({ result }, { ...fresh, classLevel: "JSS3" })).toBe("offer");
    expect(offerFor({ declined: { classLevel: "JSS2", at } }, { ...fresh, classLevel: "JSS3" })).toBe("offer");
  });

  it("resumes a check in the same class and drops one from another", () => {
    const entry = { sitting: { seed: "x", classLevel: "JSS2", startedAt: at, answers: [] } };
    expect(offerFor(entry, { ...fresh, practisedSubtopics: 9 })).toBe("resume");
    expect(sittingFor(entry, "JSS3")).toBeUndefined();
    expect(offerFor(entry, { ...fresh, classLevel: "JSS3" })).toBe("offer");
  });

  it("lets a real answer speak for a subtopic that was placed past", () => {
    const mastery = { "s.a": { subtopicId: "s.a", score: 10, state: "exploring" as const, evidenceCount: 1, lastPractisedAt: at } };
    expect([...pastIds({ s: { result } })]).toEqual(["s.a", "s.b"]);
    expect([...placedPastIds({ s: { result } }, mastery)]).toEqual(["s.b"]);
    expect(placedPastIds(undefined, {}).size).toBe(0);
  });

  it("drops what does not parse and keeps the rest", () => {
    expect(readPlacement({ good: { result }, bad: { result: { at } }, worse: 4 })).toEqual({ good: { result } });
    for (const junk of [null, undefined, "x", [], 3]) expect(readPlacement(junk)).toEqual({});
  });
});

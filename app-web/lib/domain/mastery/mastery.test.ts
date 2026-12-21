import { describe, expect, it } from "vitest";
import {
  aggregateMastery,
  applyEvidence,
  calculateXp,
  emptyRecord,
  getRecord,
  isUnlocked,
  lockReason,
  scoreToState,
  type MasteryMap,
} from "./mastery";

const SUBTOPIC = "sec.mathematics.algebra.linear-equations";
const PREREQ = "sec.mathematics.algebra.expressions";

describe("scoreToState", () => {
  it.each([
    [0, "not_started"],
    [20, "exploring"],
    [50, "developing"],
    [70, "proficient"],
    [90, "mastered"],
  ])("maps %i to %s", (score, expected) => {
    expect(scoreToState(score)).toBe(expected);
  });
});

describe("applyEvidence", () => {
  it("never leaves an attempted subtopic as not started, even at 0%", () => {
    const wrong = applyEvidence(emptyRecord(SUBTOPIC), {
      subtopicId: SUBTOPIC,
      correct: false,
      difficulty: 1,
      attempts: 1,
      hintsUsed: 0,
    });
    expect(wrong.record.score).toBe(0);
    expect(wrong.record.state).toBe("exploring");
  });

  it("corrects records saved with the old not-started state on read", () => {
    const stale = { [SUBTOPIC]: { subtopicId: SUBTOPIC, score: 0, state: "not_started" as const, evidenceCount: 4, lastPractisedAt: null } };
    expect(getRecord(stale, SUBTOPIC).state).toBe("exploring");
    expect(getRecord({}, SUBTOPIC).state).toBe("not_started");
  });

  it("gains more on harder questions", () => {
    const easy = applyEvidence(emptyRecord(SUBTOPIC), {
      subtopicId: SUBTOPIC,
      correct: true,
      difficulty: 1,
      attempts: 1,
      hintsUsed: 0,
    });
    const hard = applyEvidence(emptyRecord(SUBTOPIC), {
      subtopicId: SUBTOPIC,
      correct: true,
      difficulty: 3,
      attempts: 1,
      hintsUsed: 0,
    });
    expect(hard.delta).toBeGreaterThan(easy.delta);
  });

  it("reduces the gain when hints were used", () => {
    const unaided = applyEvidence(emptyRecord(SUBTOPIC), {
      subtopicId: SUBTOPIC,
      correct: true,
      difficulty: 2,
      attempts: 1,
      hintsUsed: 0,
    });
    const helped = applyEvidence(emptyRecord(SUBTOPIC), {
      subtopicId: SUBTOPIC,
      correct: true,
      difficulty: 2,
      attempts: 1,
      hintsUsed: 2,
    });
    expect(helped.delta).toBeLessThan(unaided.delta);
    expect(helped.delta).toBeGreaterThan(0);
  });

  it("applies a small penalty for an incorrect answer without zeroing progress", () => {
    const start = { ...emptyRecord(SUBTOPIC), score: 50, state: scoreToState(50) };
    const result = applyEvidence(start, {
      subtopicId: SUBTOPIC,
      correct: false,
      difficulty: 2,
      attempts: 1,
      hintsUsed: 0,
    });
    expect(result.record.score).toBe(47);
    expect(result.xpAwarded).toBe(0);
  });

  it("never exceeds 100", () => {
    const start = { ...emptyRecord(SUBTOPIC), score: 99 };
    const result = applyEvidence(start, {
      subtopicId: SUBTOPIC,
      correct: true,
      difficulty: 3,
      attempts: 1,
      hintsUsed: 0,
    });
    expect(result.record.score).toBe(100);
  });

  it("records an evidence count and timestamp", () => {
    const result = applyEvidence(emptyRecord(SUBTOPIC), {
      subtopicId: SUBTOPIC,
      correct: true,
      difficulty: 1,
      attempts: 1,
      hintsUsed: 0,
    });
    expect(result.record.evidenceCount).toBe(1);
    expect(result.record.lastPractisedAt).not.toBeNull();
  });
});

describe("calculateXp", () => {
  it("awards nothing for an incorrect answer", () => {
    expect(calculateXp({ subtopicId: SUBTOPIC, correct: false, difficulty: 3, attempts: 1, hintsUsed: 0 })).toBe(0);
  });

  it("awards more for harder questions", () => {
    const easy = calculateXp({ subtopicId: SUBTOPIC, correct: true, difficulty: 1, attempts: 1, hintsUsed: 0 });
    const hard = calculateXp({ subtopicId: SUBTOPIC, correct: true, difficulty: 3, attempts: 1, hintsUsed: 0 });
    expect(hard).toBeGreaterThan(easy);
  });

  it("halves XP for a right answer the student said was a guess", () => {
    const base = { subtopicId: SUBTOPIC, correct: true, difficulty: 2 as const, attempts: 1, hintsUsed: 0 };
    expect(calculateXp({ ...base, confidence: 1 })).toBe(10);
    expect(calculateXp({ ...base, confidence: 2 })).toBe(20);
    expect(calculateXp({ ...base, confidence: 3 })).toBe(20);
    expect(calculateXp(base)).toBe(20);
    expect(applyEvidence(emptyRecord(SUBTOPIC), { ...base, confidence: 1 }).xpAwarded).toBe(10);
  });

  it("gives nothing for a wrong guess", () => {
    expect(calculateXp({ subtopicId: SUBTOPIC, correct: false, difficulty: 3, attempts: 1, hintsUsed: 0, confidence: 1 })).toBe(0);
  });
});

describe("aggregateMastery", () => {
  it("averages subtopic scores", () => {
    const mastery: MasteryMap = {
      a: { ...emptyRecord("a"), score: 80 },
      b: { ...emptyRecord("b"), score: 40 },
    };
    expect(aggregateMastery(mastery, ["a", "b"]).score).toBe(60);
  });

  it("returns not_started for an empty set", () => {
    expect(aggregateMastery({}, []).state).toBe("not_started");
  });

  it("counts unvisited subtopics as zero", () => {
    const mastery: MasteryMap = { a: { ...emptyRecord("a"), score: 100 } };
    expect(aggregateMastery(mastery, ["a", "b"]).score).toBe(50);
  });
});

describe("prerequisite gating", () => {
  it("reports not-ready until the prerequisite reaches Developing", () => {
    const mastery: MasteryMap = { [PREREQ]: { ...emptyRecord(PREREQ), score: 20 } };
    expect(isUnlocked(mastery, [PREREQ])).toBe(false);
    expect(lockReason(mastery, [PREREQ], () => "Algebraic Expressions")).toContain("Algebraic Expressions");
  });

  it("phrases the prerequisite as a suggestion, not a barrier", () => {
    const mastery: MasteryMap = { [PREREQ]: { ...emptyRecord(PREREQ), score: 10 } };
    expect(lockReason(mastery, [PREREQ], () => "Algebraic Expressions")).toMatch(/suggest/i);
  });

  it("unlocks once the prerequisite is met", () => {
    const mastery: MasteryMap = { [PREREQ]: { ...emptyRecord(PREREQ), score: 45 } };
    expect(isUnlocked(mastery, [PREREQ])).toBe(true);
    expect(lockReason(mastery, [PREREQ], () => "Algebraic Expressions")).toBeNull();
  });

  it("treats a subtopic with no prerequisites as unlocked", () => {
    expect(isUnlocked({}, [])).toBe(true);
  });
});

describe("applyEvidence with confidence", () => {
  const NOW = new Date("2026-12-20T10:00:00.000Z");
  const start = { ...emptyRecord(SUBTOPIC), score: 50, evidenceCount: 4 };
  const attempt = (correct: boolean, confidence?: 1 | 2 | 3) =>
    applyEvidence(start, { subtopicId: SUBTOPIC, correct, difficulty: 2, attempts: 1, hintsUsed: 0, confidence }, NOW);
  const unrated = (correct: boolean) => attempt(correct);

  // Full gain at difficulty 2 with no hints is 7 + 2 * 4 = 15; a loss is always 3.
  it.each([
    [true, 1, 8, "Correct, but you were guessing, so it counts for less."],
    [true, 2, 15, "Correct and independent — strong evidence of understanding."],
    [true, 3, 15, "Correct and independent — strong evidence of understanding."],
    [false, 1, -3, "Incorrect answer — mastery reduced slightly and this concept will return sooner."],
    [false, 2, -3, "Incorrect answer — mastery reduced slightly and this concept will return sooner."],
    [false, 3, -3, "Wrong, though you were very sure. Mastery reduced slightly, and this subtopic comes back tomorrow."],
  ] as const)("correct %s, confidence %i: delta %i", (correct, confidence, delta, reason) => {
    const update = attempt(correct, confidence);
    expect(update.delta).toBe(delta);
    expect(update.reason).toBe(reason);
  });

  it("leaves old callers, with no rating, exactly as before", () => {
    expect(unrated(true).delta).toBe(15);
    expect(unrated(false).delta).toBe(-3);
    expect(unrated(true).record).not.toHaveProperty("returnBy");
    expect(unrated(false).record).not.toHaveProperty("returnBy");
  });

  it("marks the subtopic for an earlier return after a right guess or a confident miss", () => {
    expect(attempt(true, 1).record.returnBy).toBe("2026-12-23");
    expect(attempt(false, 3).record.returnBy).toBe("2026-12-21");
    expect(attempt(true, 2).record).not.toHaveProperty("returnBy");
    expect(attempt(false, 2).record).not.toHaveProperty("returnBy");
  });

  it("a confident right answer settles an earlier return; an unrated one leaves it", () => {
    const marked = { ...start, returnBy: "2026-12-21" };
    const rated = applyEvidence(marked, { subtopicId: SUBTOPIC, correct: true, difficulty: 2, attempts: 1, hintsUsed: 0, confidence: 3 }, NOW);
    const plain = applyEvidence(marked, { subtopicId: SUBTOPIC, correct: true, difficulty: 2, attempts: 1, hintsUsed: 0 }, NOW);
    expect(rated.record).not.toHaveProperty("returnBy");
    expect(plain.record.returnBy).toBe("2026-12-21");
  });

  it("never pushes an earlier return further away", () => {
    const marked = { ...start, returnBy: "2026-12-21" };
    const guessed = applyEvidence(marked, { subtopicId: SUBTOPIC, correct: true, difficulty: 2, attempts: 1, hintsUsed: 0, confidence: 1 }, NOW);
    expect(guessed.record.returnBy).toBe("2026-12-21");
  });

  it("a guess still gains something on the smallest gain", () => {
    const update = applyEvidence(start, { subtopicId: SUBTOPIC, correct: true, difficulty: 1, attempts: 3, hintsUsed: 2, confidence: 1 }, NOW);
    expect(update.delta).toBe(1);
  });
});

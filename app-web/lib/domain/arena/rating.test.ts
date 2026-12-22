import { describe, expect, it } from "vitest";
import {
  applyDuel,
  expectedScore,
  initialRating,
  K_NEW,
  K_SETTLED,
  opponentRating,
  OPPONENT_SPREAD,
  practisedMastery,
  RATING_FLOOR,
  ratingBand,
  ratingChange,
  START_RATING,
  topicRating,
} from "./rating";

describe("Elo maths", () => {
  it("gives equal ratings an even chance and a 400-point gap about 91%", () => {
    expect(expectedScore(1000, 1000)).toBe(0.5);
    expect(expectedScore(1400, 1000)).toBeCloseTo(0.909, 3);
    expect(expectedScore(1000, 1400) + expectedScore(1400, 1000)).toBeCloseTo(1, 10);
  });

  it("moves a new rating by half of K for an even win, and less once settled", () => {
    expect(ratingChange(1000, 1000, "win", 0)).toBe(K_NEW / 2);
    expect(ratingChange(1000, 1000, "loss", 0)).toBe(-K_NEW / 2);
    expect(ratingChange(1000, 1000, "draw", 0)).toBe(0);
    expect(ratingChange(1000, 1000, "win", 10)).toBe(K_SETTLED / 2);
  });

  it("rewards beating a stronger opponent more than a weaker one", () => {
    expect(ratingChange(1000, 1100, "win", 20)).toBeGreaterThan(ratingChange(1000, 900, "win", 20));
    expect(ratingChange(1000, 900, "loss", 20)).toBeLessThan(ratingChange(1000, 1100, "loss", 20));
  });

  it("never takes a rating below the floor", () => {
    expect(RATING_FLOOR + ratingChange(RATING_FLOOR, 1500, "loss", 0)).toBe(RATING_FLOOR);
  });

  it("is zero-sum between equally settled sides", () => {
    expect(ratingChange(1060, 980, "win", 30) + ratingChange(980, 1060, "loss", 30)).toBe(0);
  });
});

describe("starting points", () => {
  it("starts a student with no evidence at 1000 and maps mastery 0–100 to 700–1300", () => {
    expect(initialRating({ score: 0, evidence: 0 })).toBe(START_RATING);
    expect(initialRating({ score: 0, evidence: 3 })).toBe(700);
    expect(initialRating({ score: 50, evidence: 3 })).toBe(1000);
    expect(initialRating({ score: 100, evidence: 3 })).toBe(1300);
  });

  it("pitches a weak topic below the subject and a strong one above, within the spread", () => {
    const subject = { score: 60, evidence: 5 };
    expect(topicRating(1000, { score: 40, evidence: 2 }, subject)).toBe(920);
    expect(topicRating(1000, { score: 75, evidence: 2 }, subject)).toBe(1060);
    expect(topicRating(1000, { score: 100, evidence: 2 }, { score: 0, evidence: 1 })).toBe(1150);
    expect(topicRating(1000, { score: 0, evidence: 0 }, subject)).toBe(1000);
  });

  it("averages mastery only over practised subtopics", () => {
    const mastery = {
      a: { subtopicId: "a", score: 80, state: "proficient" as const, evidenceCount: 4, lastPractisedAt: null },
      b: { subtopicId: "b", score: 0, state: "not_started" as const, evidenceCount: 0, lastPractisedAt: null },
    };
    expect(practisedMastery(mastery, ["a", "b", "c"])).toEqual({ score: 80, evidence: 1 });
    expect(practisedMastery(mastery, ["b"])).toEqual({ score: 0, evidence: 0 });
  });

  it("draws the opponent within the spread of the student", () => {
    expect(opponentRating(1000, 0)).toBe(1000 - OPPONENT_SPREAD);
    expect(opponentRating(1000, 1)).toBe(1000 + OPPONENT_SPREAD);
    expect(opponentRating(1000, 0.5)).toBe(1000);
  });
});

describe("applyDuel", () => {
  it("creates the record from the start rating and counts the result", () => {
    const r = applyDuel(undefined, 1000, 1000, 1000, "win", "2026-12-22T10:00:00Z");
    expect(r).toMatchObject({ rating: 1020, games: 1, wins: 1, draws: 0, losses: 0, peak: 1020 });
  });

  it("applies the change worked out at the topic's pitch to the subject rating, and keeps the peak", () => {
    const start = { rating: 1100, games: 12, wins: 6, draws: 1, losses: 5, peak: 1130, lastAt: "x" };
    const r = applyDuel(start, 1100, 950, 950, "loss", "y");
    expect(r.rating).toBe(1100 - K_SETTLED / 2);
    expect(r.peak).toBe(1130);
    expect(r.losses).toBe(6);
  });

  it("names every band in plain words", () => {
    expect([700, 900, 1050, 1200, 1400].map(ratingBand)).toEqual(["Finding your feet", "Getting there", "Solid", "Strong", "Formidable"]);
  });
});

import { describe, expect, it } from "vitest";
import { ratingLine, resultWords } from "./wording";

describe("result wording", () => {
  it("names the winner with the score, and explains a win on time", () => {
    expect(resultWords("duel", { score: 6, total: 8, ms: 90_000, opponentScore: 5, outcome: "win", ratingBefore: 1000, ratingAfter: 1018 }, "Spark")).toMatchObject({
      title: "You won, 6 to 5",
      line: "Rating 1000 to 1018 (+18).",
      tone: "good",
    });
    expect(resultWords("duel", { score: 5, total: 8, ms: 90_000, opponentScore: 5, outcome: "loss", ratingBefore: 1000, ratingAfter: 990 }, "Spark")).toMatchObject({
      title: "Spark won on time, 5 each",
      line: "Level on light; Spark was quicker. Rating 1000 to 990 (−10).",
    });
    expect(resultWords("duel", { score: 4, total: 8, ms: 1, opponentScore: 4, outcome: "draw" }, "Spark").title).toBe("A draw, 4 each");
  });

  it("reads the light, not the number right, when a battle has it", () => {
    expect(resultWords("duel", { score: 5, total: 8, ms: 1, opponentScore: 6, light: 9, opponentLight: 7, outcome: "win" }, "Blackout").title).toBe("You won, 9 to 7");
    expect(resultWords("versus", { score: 4, total: 8, ms: 1, opponentScore: 5, light: 6, opponentLight: 9, outcome: "loss" }, "Blackout")).toMatchObject({
      title: "Player 2 lit the city, 9 to 6",
      line: "Player 1 got 4 of 8 right, player 2 got 5.",
    });
  });

  it("says what a personal-best run changed", () => {
    expect(resultWords("best", { score: 7, total: 10, ms: 125_000, newBest: true }, "Spark").line).toContain("first run");
    expect(resultWords("best", { score: 8, total: 10, ms: 125_000, newBest: true, previousBest: { score: 7, total: 10, ms: 100_000 } }, "Spark")).toMatchObject({
      title: "A new personal best",
      line: "8 of 10 in 2:05: 1 more right than before.",
    });
    expect(resultWords("best", { score: 8, total: 10, ms: 100_000, newBest: true, previousBest: { score: 8, total: 10, ms: 130_000 } }, "Spark").line).toContain("0:30 quicker");
    expect(resultWords("best", { score: 6, total: 10, ms: 100_000, newBest: false, previousBest: { score: 8, total: 10, ms: 130_000 } }, "Spark").line).toBe(
      "Your best stays at 8 of 10 in 2:10.",
    );
  });

  it("tells a weekly card from a practice run, and a set-aside match from both", () => {
    expect(resultWords("weekly", { score: 9, total: 12, ms: 240_000, counted: true }, "Spark").line).toContain("on your card");
    expect(resultWords("weekly", { score: 11, total: 12, ms: 240_000, counted: false }, "Spark").line).toContain("practice run");
    expect(resultWords("duel", { score: 1, total: 8, ms: 0, abandoned: true }, "Spark").title).toBe("Match set aside");
  });

  it("never shows a plus sign for no change", () => {
    expect(ratingLine(1000, 1000)).toBe("Rating unchanged at 1000.");
  });
});

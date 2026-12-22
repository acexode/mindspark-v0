import { describe, expect, it } from "vitest";
import { seededRng } from "@/lib/domain/utme/random";
import { botAccuracy, planBot } from "./bot";

const questions = Array.from({ length: 8 }, (_, i) => ({ difficulty: (i % 3) + 1, limitMs: 30_000 }));

describe("the computer opponent", () => {
  it("plays the same way every time for the same seed", () => {
    expect(planBot(1000, questions, seededRng("match-1"))).toEqual(planBot(1000, questions, seededRng("match-1")));
    expect(planBot(1000, questions, seededRng("match-1"))).not.toEqual(planBot(1000, questions, seededRng("match-2")));
  });

  it("is more accurate on easy questions and when stronger, never certain or hopeless", () => {
    expect(botAccuracy(1000, 1)).toBeGreaterThan(botAccuracy(1000, 2));
    expect(botAccuracy(1000, 2)).toBeGreaterThan(botAccuracy(1000, 3));
    expect(botAccuracy(1200, 2)).toBeGreaterThan(botAccuracy(900, 2));
    expect(botAccuracy(3000, 1)).toBe(0.95);
    expect(botAccuracy(100, 3)).toBe(0.15);
  });

  it("answers within the time limit and not impossibly fast", () => {
    for (let s = 0; s < 50; s++) {
      for (const turn of planBot(900 + s * 10, questions, seededRng(`t${s}`))) {
        expect(turn.ms).toBeGreaterThanOrEqual(1_800);
        expect(turn.ms).toBeLessThan(30_000);
      }
    }
  });

  it("matches its expected accuracy over many questions, and a stronger bot is quicker", () => {
    const many = Array.from({ length: 4000 }, () => ({ difficulty: 2, limitMs: 30_000 }));
    const plan = planBot(1000, many, seededRng("big"));
    const share = plan.filter((t) => t.correct).length / plan.length;
    expect(share).toBeGreaterThan(botAccuracy(1000, 2) - 0.03);
    expect(share).toBeLessThan(botAccuracy(1000, 2) + 0.03);
    const mean = (p: { ms: number }[]) => p.reduce((n, t) => n + t.ms, 0) / p.length;
    expect(mean(planBot(1300, many, seededRng("big")))).toBeLessThan(mean(planBot(800, many, seededRng("big"))));
  });

  it("makes close matches: against a side of its own rating it wins about half the time", () => {
    // Simulate a student of the same rating answering with the same accuracy model.
    let botWins = 0;
    let studentWins = 0;
    for (let s = 0; s < 400; s++) {
      const rng = seededRng(`student-${s}`);
      const bot = planBot(1000, questions, seededRng(`bot-${s}`));
      const botScore = bot.filter((t) => t.correct).length;
      const studentScore = questions.filter((q) => rng() < botAccuracy(1000, q.difficulty)).length;
      if (botScore > studentScore) botWins++;
      if (studentScore > botScore) studentWins++;
    }
    expect(Math.abs(botWins - studentWins)).toBeLessThan(60);
  });
});

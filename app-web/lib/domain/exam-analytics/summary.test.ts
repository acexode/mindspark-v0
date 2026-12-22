import { describe, expect, it } from "vitest";
import { factsText, numbersIn, summaryPrompt, summarySchema, unsupportedNumbers, type SummaryFacts } from "./summary";

const facts: SummaryFacts = {
  paper: "UTME full mock",
  headline: "18 marks short of your target of 230. Your quickest win is moving on from questions that hold you up: about 9.5 marks on this paper.",
  score: "Score: 212 of 400. Target: 230.",
  time: "Time: 118 of 120 minutes used.",
  findings: [
    { kind: "sinks", title: "9 questions held you up", body: "Between them they took 14 minutes more than your usual pace.", action: "When a question passes 90 seconds, choose your best guess, flag it and move on.", keep: false },
    { kind: "changes", title: "Your second looks earned marks", body: "You changed 6 answers; 4 of those changes made them right.", action: "Keep flagging the questions you doubt.", keep: true },
  ],
  trend: [],
};

describe("numbersIn", () => {
  it("reads digits, decimals, thousands and number words, but not 'one'", () => {
    expect(numbersIn("You lost 9.5 marks on 1,200 seconds; one habit, two fixes and Twenty minutes.")).toEqual([9.5, 1200, 2, 20]);
  });
});

describe("unsupportedNumbers", () => {
  it("accepts numbers the findings contain, in digits or words", () => {
    expect(unsupportedNumbers("Nine questions took 14 minutes more than usual, which cost about 9.5 marks.", facts)).toEqual([]);
  });

  it("catches an invented or combined figure", () => {
    expect(unsupportedNumbers("You could have scored 240, about 28 marks more.", facts)).toEqual([240, 28]);
  });
});

describe("summarySchema", () => {
  const long = (s: string) => `${s} Keep the same calm pace through the whole paper next time and trust the plan you made before you began.`;
  it("passes a clean paragraph and rejects one with a made-up number or an exclamation mark", () => {
    const schema = summarySchema(facts);
    expect(schema.safeParse({ summary: long("Nine questions held you up and took 14 extra minutes.") }).success).toBe(true);
    const bad = schema.safeParse({ summary: long("You were 25 minutes slow.") });
    expect(bad.success).toBe(false);
    expect(JSON.stringify(bad.error?.issues)).toMatch(/25/);
    expect(schema.safeParse({ summary: long("Well done!") }).success).toBe(false);
    // With no earlier paper there is no progress to report, and labels are not copied with their brackets.
    expect(schema.safeParse({ summary: long("You are making steady progress in this subject.") }).success).toBe(false);
    expect(schema.safeParse({ summary: long("Nine questions held you up (a habit to change).") }).success).toBe(false);
  });
});

describe("prompt", () => {
  it("carries only the templated findings, with no question text or answer key", () => {
    const text = factsText(facts);
    expect(text).toContain("A habit to fix (staying too long on a few questions): 9 questions held you up.");
    expect(text).toContain("A habit to keep (changing answers): Your second looks earned marks.");
    expect(summaryPrompt(facts)).not.toMatch(/correctOptionId|option [a-d]\b/i);
  });
});

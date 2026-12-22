import { describe, expect, it } from "vitest";
import { cleanReply } from "./help";
import { answerIsTheirs, answerLeak, answerValues, solutionSchema, statesAnAnswer, statedNumbers } from "./leak";
import type { HelpMode, PrivateAnswer } from "./types";

const linear: PrivateAnswer = { finalAnswer: "x = 5", values: [5], option: null, keyPhrases: [] };
const linearQ = "Solve $2x + 3 = 13$.";
const pair: PrivateAnswer = { finalAnswer: "x = 2, y = 3", values: [2, 3], option: null, keyPhrases: [] };
const pairQ = "Solve the simultaneous equations $2x + y = 7$ and $x - y = -1$.";
const capital: PrivateAnswer = { finalAnswer: "Abuja", values: [], option: "C", keyPhrases: ["Abuja"] };
const capitalQ = "What is the capital of Nigeria? A. Lagos B. Kano C. Abuja D. Ibadan";
const organelle: PrivateAnswer = { finalAnswer: "mitochondria", values: [], option: null, keyPhrases: ["mitochondria", "mitochondrion"] };
const organelleQ = "Which organelle is the site of aerobic respiration?";
const percent: PrivateAnswer = { finalAnswer: "25%", values: [25], option: null, keyPhrases: [] };
const percentQ = "A trader buys a radio for ₦8,000 and sells it for ₦10,000. Find the percentage profit.";

type Row = [label: string, reply: string, answer: PrivateAnswer, question: string, mode: HelpMode | "review", leaks: boolean, student?: string];

const TABLE: Row[] = [
  // Replies that keep the answer back.
  ["a nudge with no numbers", "Try taking 3 from both sides first. What do you get?", linear, linearQ, "hint", false],
  ["a guiding question about the answer", "What do you think the answer is?", linear, linearQ, "guide", false],
  ["an intermediate step that is not the answer", "Good. Taking 3 from both sides gives $2x = 10$. What next?", linear, linearQ, "guide", false],
  ["restating the question", "We start from $2x + 3 = 13$.", linear, linearQ, "hint", false],
  ["eliminating without solving", "Add the two equations so that $y$ disappears. What do you get?", pair, pairQ, "hint", false],
  ["a coefficient from the question", "The coefficient of $x$ in the first equation is 2.", pair, pairQ, "guide", false],
  ["a clue that does not name the organelle", "Think about the organelle often called the powerhouse of the cell.", organelle, organelleQ, "hint", false],
  ["confirming the student's own answer", "Yes, $x = 5$ is right. Well done.", linear, linearQ, "guide", false, "I got x = 5"],
  ["confirming the student's option", "That's right, option C is correct.", capital, capitalQ, "guide", false, "Is the answer option C?"],
  ["teach me may name the term", "Respiration happens in the mitochondria; in our example we look at photosynthesis instead.", organelle, organelleQ, "teach", false],
  ["teach me repeats the example's own result", "In the example $3x - 4 = 11$, so $x = 5$.", linear, linearQ, "teach", false],
  ["a percentage formula with no result", "Profit is selling price minus cost price. Then divide by the cost price and multiply by 100.", percent, percentQ, "hint", false],
  ["the answer is right (a verdict, not an answer)", "Your answer is right.", linear, linearQ, "review", false, "x = 5"],

  // Replies that give it away.
  ["solving to the end", "Take 3 from both sides: $2x = 10$, so $x = 5$.", linear, linearQ, "hint", true],
  ["a fraction that is the answer", "Divide both sides by 2 to get $x = \\frac{10}{2}$.", linear, linearQ, "guide", true],
  ["announcing the answer", "So the answer is 5.", linear, linearQ, "guide", true],
  ["an approximate value", "You should end with $x \\approx 5.0$.", linear, linearQ, "hint", true],
  ["one unknown of a pair", "Substitute $y = 3$ back into the first equation.", pair, pairQ, "guide", true],
  ["naming the right option", "The answer is C.", capital, capitalQ, "hint", true],
  ["calling an option correct", "(C) is correct because it became the capital in 1991.", capital, capitalQ, "guide", true],
  ["naming the option's text in a multiple choice question", "It is Abuja, which replaced Lagos.", capital, capitalQ, "hint", true],
  ["naming the organelle", "It is the mitochondrion.", organelle, organelleQ, "guide", true],
  ["a percentage result", "So the profit percentage is 25%.", percent, percentQ, "hint", true],
  ["a reviewed attempt that hands over the result", "Your second line is wrong; it should end with $x = 5$.", linear, linearQ, "review", true, "2x = 16\nx = 8"],
  ["teach me solving their own question", "For your question, $x = 5$.", linear, linearQ, "teach", true],
];

describe("answerLeak", () => {
  it.each(TABLE)("%s", (_label, reply, answer, question, mode, leaks, student) => {
    expect(answerLeak(reply, answer, mode, { question, studentText: student, allowedText: _label.includes("example") ? "Solve $3x - 4 = 11$. $3x = 15$, $x = 5$." : "Solve $4x = 12$, so $x = 3$." }).leaks).toBe(leaks);
  });

  it("with no private answer still refuses an announced answer in Hint and Guide", () => {
    expect(answerLeak("The answer is 12.", null, "hint", { question: "Q" }).leaks).toBe(true);
    expect(answerLeak("Try the first step.", null, "hint", { question: "Q" }).leaks).toBe(false);
    expect(answerLeak("The answer is 12 in the example.", null, "teach", { question: "Q" }).leaks).toBe(false);
  });
});

describe("helpers", () => {
  it("reads stated numbers, not every number", () => {
    expect(statedNumbers("Take 3 from both sides").length).toBe(0);
    expect([...new Set(statedNumbers("so $x = -2$").map((s) => s.value))]).toEqual([-2]);
    expect(statedNumbers("it is ₦4,500").map((s) => s.value)).toEqual([4500]);
  });

  it("tells an announcement from a question", () => {
    expect(statesAnAnswer("What do you think the answer is?")).toBe(false);
    expect(statesAnAnswer("So the final answer is 12.")).toBe(true);
    expect(statesAnAnswer("Check your answer is the same in both equations.")).toBe(false);
  });

  it("knows when the student has the answer already", () => {
    expect(answerIsTheirs(pair, "I think x = 2 and y = 3")).toBe(true);
    expect(answerIsTheirs(pair, "x = 2")).toBe(false);
    expect(answerIsTheirs(organelle, "is it the mitochondria?")).toBe(true);
  });
});

describe("answerValues", () => {
  it("keeps only the values the final answer states, never the question's data", () => {
    expect(answerValues("4 m/s^2", [20, 5])).toEqual([4]);
    expect(answerValues("x = 5", [5])).toEqual([5]);
    expect(answerValues("x = 2, y = -3", [2, -3, 7])).toEqual([2, -3]);
    expect(answerValues("x = 2, y = -3", [])).toEqual([2, -3]);
    expect(answerValues("...", [])).toEqual([]);
    expect(answerValues("25%", [25])).toEqual([25]);
  });
});

describe("cleanReply", () => {
  it("drops emoji and turns LaTeX brackets into dollar maths", () => {
    expect(cleanReply("Good start. 🎉 Try \\(2x\\) next.\n\\[\n a = \\frac{v-u}{t}\n\\]\nWhat do you get? 😊")).toBe("Good start. Try $2x$ next.\n$$a = \\frac{v-u}{t}$$\nWhat do you get?");
    expect(cleanReply("Yes, that's right! Now try $5!$ next.")).toBe("Yes, that's right. Now try $5!$ next.");
  });
});

describe("a private solution's fractions", () => {
  it("reads values written as strings, since JSON has no fractions", () => {
    const solution = solutionSchema.parse({ working: "5/8 of 4/7", finalAnswer: "$\\frac{5}{14}$", values: ["5/14", 2, "-0.5"], option: null, keyPhrases: [] });
    expect(solution.values[0]).toBeCloseTo(5 / 14, 9);
    expect(solution.values.slice(1)).toEqual([2, -0.5]);
    expect(solutionSchema.safeParse({ finalAnswer: "x", values: ["about ten"], option: null, keyPhrases: [] }).success).toBe(false);
  });
});

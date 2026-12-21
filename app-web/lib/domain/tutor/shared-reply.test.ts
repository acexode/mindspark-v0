import { describe, expect, it } from "vitest";
import { isSharedReplyTurn } from "./shared-reply";

const question = { questionId: "sec.mathematics.algebra.linear-equations.q1", studentAnswer: { optionId: "b" } };

describe("isSharedReplyTurn", () => {
  it("shares a first-turn question chip on a chosen option", () => {
    expect(isSharedReplyTurn({ ...question, userMessage: "Break this question down step by step." }, "secondary")).toBe(true);
    expect(isSharedReplyTurn({ ...question, userMessage: "Show me a worked solution." }, "undergraduate")).toBe(true);
  });

  it("shares a first-turn lesson chip, except Quiz me", () => {
    expect(isSharedReplyTurn({ subtopicId: "sec.x.y.z", userMessage: "Explain this simply, like I'm new to it." }, "secondary")).toBe(true);
    expect(isSharedReplyTurn({ subtopicId: "sec.x.y.z", userMessage: "Ask me one question to check I understand." }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ userMessage: "Give me an example." }, "secondary")).toBe(false);
  });

  it("never shares anything the student wrote or brought", () => {
    const chip = "Break this question down step by step.";
    expect(isSharedReplyTurn({ ...question, userMessage: "why is it b" }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ ...question, userMessage: `${chip} please` }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ ...question, userMessage: chip, history: [{}] }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ ...question, userMessage: chip, skill: "socrates" }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ ...question, userMessage: chip, selection: { text: "x" } }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ ...question, userMessage: chip, alternateExplanation: true }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ questionId: "q", studentAnswer: { value: "42" }, userMessage: chip }, "secondary")).toBe(false);
    expect(isSharedReplyTurn({ questionId: "q", userMessage: chip }, "secondary")).toBe(false);
    // A chip from the other level's set is not one this student was shown.
    expect(isSharedReplyTurn({ ...question, userMessage: chip }, "undergraduate")).toBe(false);
  });
});

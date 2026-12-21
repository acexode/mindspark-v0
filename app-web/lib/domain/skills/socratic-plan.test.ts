import { describe, expect, it } from "vitest";
import { questionForObjective, socraticFallbackTurn, socraticPlan } from "./socratic-plan";
import { skillFallback, dialogueSkill, toTutorSkill } from "./dialogue";

const objectives = ["Solve linear equations in one variable.", "Explain why the same operation is done to both sides.", "Identify the unknown in a word problem."];

describe("Socrates without a model", () => {
  it("turns each objective into a question shaped by its verb", () => {
    expect(questionForObjective(objectives[0])).toBe("Suppose you had to solve linear equations in one variable. What would your very first step be, and why that one?");
    expect(questionForObjective(objectives[1])).toMatch(/^How would you explain why the same operation/);
    expect(questionForObjective(objectives[2])).toMatch(/what would you look for first\?$/);
    expect(questionForObjective("Appreciate algebra")).toMatch(/^What would it take to appreciate algebra\?/);
  });

  it("plans an opening, one question per objective and a closing, at most six", () => {
    const plan = socraticPlan({ focus: "Linear equations", objectives });
    expect(plan).toHaveLength(5);
    expect(plan[0]).toMatch(/what do you already know about Linear equations/);
    expect(plan.at(-1)).toMatch(/main idea of Linear equations/);
    expect(socraticPlan({ focus: "x", objectives: Array(10).fill("Define a term.") })).toHaveLength(6);
    expect(plan.every((q) => q.trim().endsWith("?"))).toBe(true);
  });

  it("starts from the highlighted passage when there is one", () => {
    expect(socraticPlan({ focus: "x", objectives, fromSelection: true })[0]).toMatch(/part you highlighted/);
  });

  it("asks the next question and says plainly that replies are not checked offline", () => {
    const plan = socraticPlan({ focus: "Linear equations", objectives });
    expect(socraticFallbackTurn(plan, 0)).toBe(plan[0]);
    expect(socraticFallbackTurn(plan, 2)).toMatch(/can't judge that in detail/);
    expect(socraticFallbackTurn(plan, 2)).toContain(plan[2]);
    expect(socraticFallbackTurn(plan, 99)).toMatch(/last question/);
  });

  it("keeps asking even when the student demands the answer", () => {
    const skill = toTutorSkill(dialogueSkill("socrates")!);
    const reply = skillFallback({ skill, subjectName: "Mathematics", subtopicName: "Linear equations", objectives, skillTurn: 1 });
    expect(reply?.state).toBe("plan");
    expect(reply?.response.trim().endsWith("?")).toBe(true);
  });

  it("marks analogy as needing a model, and leaves hint to the tutor's own fallback", () => {
    expect(skillFallback({ skill: toTutorSkill(dialogueSkill("analogy")!), subjectName: "x", objectives })?.state).toBe("needs-model");
    expect(skillFallback({ skill: toTutorSkill(dialogueSkill("hint")!), subjectName: "x", objectives })).toBeNull();
    expect(skillFallback({ subjectName: "x", objectives })).toBeNull();
  });

  it("only resolves available dialogue skills", () => {
    expect(dialogueSkill("sticky-notes")).toBeNull();
    expect(dialogueSkill("naija-mode")).toBeNull();
    expect(dialogueSkill(undefined)).toBeNull();
    expect(dialogueSkill("socrates")?.dialogue.span).toBe("session");
  });
});

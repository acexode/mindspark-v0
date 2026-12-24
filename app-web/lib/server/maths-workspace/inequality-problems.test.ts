import { describe, expect, it, vi } from "vitest";
import { getQuestionById } from "@/lib/content/loader";
import { checkWork } from "@/lib/domain/maths-workspace/check";
import { answerFromLine } from "@/lib/domain/maths-workspace/grade";
import { quickHint } from "@/lib/domain/maths-workspace/hints";
import { plainSigns } from "@/lib/domain/maths-workspace/inequality";
import { toPublicProblem } from "@/lib/domain/maths-workspace/problems";
import { hintGivesAway } from "@/lib/domain/maths-workspace/tutor-hint";

vi.mock("server-only", () => ({}));
const { problemsForSubject } = await import("./problems");

/** Every inequality the bank gives the workspace, worked out from its own answer key. */
describe("inequalities from the Mathematics bank", () => {
  const problems = problemsForSubject("sec.mathematics").filter((p) => p.kind === "inequality");
  const keyOf = (id: string) => {
    const question = getQuestionById(id)!;
    return { question, key: question.options!.find((o) => o.id === question.correctOptionId)!.text.replace(/\$/g, "") };
  };

  it("finds them for senior and junior classes", () => {
    expect(problems.length).toBeGreaterThanOrEqual(45);
    expect(problems.filter((p) => p.subtopicId!.includes(".jss-")).length).toBeGreaterThanOrEqual(8);
  });

  it("each is finished by its own key, marked right, and has a number line to draw", () => {
    for (const p of problems) {
      const { question, key } = keyOf(p.questionId!);
      const check = checkWork(p, [key]);
      expect(check.solved, `${p.ref}: ${key}`).toBe(true);
      expect(check.solution!.length, p.ref).toBeGreaterThan(0);
      expect(answerFromLine(p, question, check.answer!), p.ref).toEqual({ optionId: question.correctOptionId });
    }
  });

  it("each refuses its key with the sign pointing the other way", () => {
    const turn: Record<string, string> = { "<": ">", ">": "<", "≤": "≥", "≥": "≤" };
    for (const p of problems) {
      const wrong = plainSigns(keyOf(p.questionId!).key).replace(/[<>≤≥]/g, (sign) => turn[sign]!);
      expect(checkWork(p, [wrong]).lines[0]!.status, `${p.ref}: ${wrong}`).toBe("wrong");
    }
  });

  it("each refuses every other option", () => {
    for (const p of problems) {
      const { question } = keyOf(p.questionId!);
      for (const option of question.options!.filter((o) => o.id !== question.correctOptionId)) {
        expect(checkWork(p, [option.text.replace(/\$/g, "")]).solved, `${p.ref}: ${option.text}`).toBe(false);
      }
    }
  });

  it("the browser never gets the answer, and no quick hint says it", () => {
    for (const p of problems) {
      const sent = toPublicProblem(p);
      expect(sent).not.toHaveProperty("answer");
      expect(hintGivesAway(quickHint(sent, [], checkWork(p, [])).text, p), p.ref).toBe(false);
    }
  });
});

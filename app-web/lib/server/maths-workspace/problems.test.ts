import { describe, expect, it, vi } from "vitest";
import { getQuestionById, getQuestionsForSubject } from "@/lib/content/loader";
import { checkWork } from "@/lib/domain/maths-workspace/check";
import { toPublicProblem } from "@/lib/domain/maths-workspace/problems";

vi.mock("server-only", () => ({}));
const { problemsForSubject, resolveProblem, workspaceLinks } = await import("./problems");

const MATHS = "sec.mathematics";

describe("the workspace's problems, from the real Mathematics bank", () => {
  const problems = problemsForSubject(MATHS);

  it("finds a useful number, every one a checkable bank question", () => {
    expect(problems.length).toBeGreaterThan(50);
    for (const problem of problems) {
      const question = getQuestionById(problem.questionId!);
      expect(question && ["mcq", "numeric", "short_answer"].includes(question.type)).toBe(true);
      if (problem.kind === "rewrite") expect(problem.key).toBeTruthy();
      else expect(problem.answer.length).toBeGreaterThan(0);
      if (problem.kind === "solve") expect(problem.variable).toMatch(/^[a-z]$/i);
    }
  });

  it("each one's own answer, written as the last line, solves it", () => {
    for (const problem of problems.filter((p) => p.kind === "solve")) {
      const v = problem.variable!;
      const last = problem.answer.map((r) => `${v}=${Number.isInteger(r) ? r : r.toFixed(12)}`).join("\\text{ or }");
      const check = checkWork(problem, [last]);
      expect(check.lines[0]?.status, `${problem.ref}: ${last}`).not.toBe("wrong");
    }
  });

  it("never sends the answer to the browser", () => {
    for (const problem of problems) expect(toPublicProblem(problem)).not.toHaveProperty("answer");
  });

  it("resolves only question references it can check", () => {
    const first = problems[0]!;
    expect(resolveProblem(first.ref)?.ref).toBe(first.ref);
    expect(resolveProblem("ex:sec.mathematics.algebra.linear-equations.ex1")).toBeNull();
    expect(resolveProblem("q:sec.mathematics.no-such.question.q001")).toBeNull();
  });

  it("links from practice only the questions the workspace can take", () => {
    const ids = getQuestionsForSubject(MATHS).map((q) => q.id);
    const links = workspaceLinks(ids, MATHS);
    expect(Object.keys(links).sort()).toEqual(problems.map((p) => p.questionId!).sort());
    for (const href of Object.values(links)) expect(href).toMatch(/^\/workspace\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/q\d+$/);
  });
});

describe("worked examples in the workspace (try it yourself)", async () => {
  const { getWorkedExamples, getSubject } = await import("@/lib/content/loader");
  const { tryItYourselfFor } = await import("./problems");
  const subject = getSubject(MATHS)!;
  const examples = subject.topics.flatMap((t) => t.subtopics.flatMap((s) => getWorkedExamples(s.id)));

  it("offers something after examples the workspace can check, and each link opens a problem", () => {
    const offers = examples.map((e) => ({ id: e.id, offer: tryItYourselfFor(e.id) }));
    expect(offers.filter((o) => o.offer).length).toBeGreaterThan(10);
    for (const { id, offer } of offers) {
      if (!offer) continue;
      const slug = offer.href.split("/").pop()!;
      const ref = offer.kind === "same" ? `ex:${id}` : `q:${id.replace(/\.we\d+$/, "")}.${slug}`;
      expect(resolveProblem(ref), `${id} -> ${offer.href}`).not.toBeNull();
      if (offer.kind === "same") expect(slug).toBe(id.split(".").pop());
    }
  });

  it("an example worked without looking has the example's own answer, kept off the public shape and not graded", () => {
    const usable = examples.map((e) => resolveProblem(`ex:${e.id}`)).filter((p) => p !== null);
    expect(usable.length).toBeGreaterThan(5);
    for (const problem of usable) {
      expect(problem.questionId).toBeUndefined();
      expect("answer" in toPublicProblem(problem)).toBe(false);
      if (problem.kind !== "solve") continue;
      const v = problem.variable!;
      const last = problem.answer.map((r) => `${v}=${Number.isInteger(r) ? r : r.toFixed(12)}`).join("\\text{ or }");
      expect(checkWork(problem, [last]).lines[0]?.status, problem.ref).not.toBe("wrong");
    }
  });

  it("an unknown example resolves to nothing", () => {
    expect(resolveProblem("ex:sec.mathematics.algebra.linear-equations.we99")).toBeNull();
    expect(tryItYourselfFor("sec.mathematics.algebra.linear-equations.we99")).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { getContentIndex } from "@/lib/content/loader";
import { rankByQuestions, buildWordIndex } from "@/lib/domain/homework/word-index";
import { levelEntries } from "./catalogue";
import { mapQuestions } from "./map";

vi.mock("server-only", () => ({}));

const subjects = ["mathematics", "english", "biology", "physics", "chemistry"].map((s) => `sec.${s}`);
const senior = { educationLevel: "secondary" as const, classLevel: "SS2", selectedSubjectIds: subjects };
const place = async (text: string, profile = senior) => (await mapQuestions([text], profile, { providers: [] }))[0]?.subtopicId ?? null;

describe("placing homework with no model", () => {
  it("finds the lesson a question is about, though the question never names it", async () => {
    expect(await place("A ladder 5 m long leans against a wall with its foot 3 m from the wall. How high does it reach?")).toMatch(/^sec\.mathematics\.(jss-measurement|geometry|trigonometry)\./);
    expect(await place("Name three organs of the digestive system.")).toBe("sec.biology.nutrition.digestion-in-mammals");
    expect(await place("Solve 3x - 4 = 11")).toBe("sec.mathematics.algebra.linear-equations");
    expect(await place("Give the opposite of the word generous")).toMatch(/^sec\.english\./);
  });

  it("gives a junior student a junior lesson for the same words", async () => {
    expect(await place("Name three organs of the digestive system.", { ...senior, classLevel: "JSS1" })).toMatch(/^sec\.biology\.jss-/);
  });

  it("goes outside the student's subjects only when another fits far better", async () => {
    expect(await place("State two functions of the Senate in Nigeria's legislature.")).toMatch(/^sec\.government\./);
  });

  it("puts most questions it has never seen in the right subject", () => {
    const content = getContentIndex();
    const entries = levelEntries({ educationLevel: "secondary" });
    const heldBack = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 60 === 0;
    const questions = entries.flatMap((e) => (content.questionsBySubtopicId.get(e.id) ?? []).filter((q) => !q.passageId));
    const index = buildWordIndex(entries, (id) => (content.questionsBySubtopicId.get(id) ?? []).filter((q) => !q.passageId && !heldBack(q.id)).map((q) => q.stem));
    const unseen = questions.filter((q) => heldBack(q.id));
    const right = (parts: number) => unseen.filter((q) => rankByQuestions(q.stem, index)[0]?.id.split(".").slice(0, parts).join(".") === q.subtopicId.split(".").slice(0, parts).join(".")).length / unseen.length;
    expect(unseen.length).toBeGreaterThan(200);
    expect(right(2)).toBeGreaterThan(0.85);
    expect(right(4)).toBeGreaterThan(0.45);
  });
});

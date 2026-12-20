import { describe, expect, it } from "vitest";
import type { ContentIndex } from "./loader";
import { findCycles, prerequisiteCoverage, validatePrerequisites } from "./prerequisite-validate";
import type { Subject, Subtopic } from "./schema";

function subtopic(id: string, order: number, prerequisites: string[] = []): Subtopic {
  return { id, name: id, order, summary: "A test subtopic.", prerequisites, objectives: [{ id: `${id}.o1`, text: "A test objective." }] };
}

function subjectWith(id: string, subtopics: Subtopic[]): Subject {
  const level = id.startsWith("ug.") ? "undergraduate" : "secondary";
  return {
    id,
    level,
    name: id,
    shortName: id,
    description: "A subject used only in this test file.",
    curricula: ["WAEC"],
    classLevels: ["SS1"],
    accentColor: "#123456",
    icon: "book",
    provenance: { sources: [{ id: "t", title: "Test", type: "authored" }], reviewStatus: "draft", verified: false },
    topics: [{ id: `${id}.t`, name: "Topic", order: 1, summary: "A test topic.", classLevels: ["SS1"], subtopics }],
  };
}

function indexOf(...subjects: Subject[]): Pick<ContentIndex, "subjects" | "subtopicById"> {
  const subtopicById: ContentIndex["subtopicById"] = new Map();
  for (const subject of subjects) {
    for (const topic of subject.topics) for (const s of topic.subtopics) subtopicById.set(s.id, { subtopic: s, topic, subject });
  }
  return { subjects, subtopicById };
}

describe("prerequisite checks", () => {
  it("accepts a prerequisite in another subject at the same level", () => {
    const maths = subjectWith("sec.maths", [subtopic("sec.maths.t.graphs", 1)]);
    const physics = subjectWith("sec.physics", [subtopic("sec.physics.t.motion", 1, ["sec.maths.t.graphs"])]);
    expect(validatePrerequisites(indexOf(maths, physics)).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("rejects a prerequisite at another level", () => {
    const maths = subjectWith("sec.maths", [subtopic("sec.maths.t.graphs", 1)]);
    const course = subjectWith("ug.mech", [subtopic("ug.mech.t.motion", 1, ["sec.maths.t.graphs"])]);
    expect(validatePrerequisites(indexOf(maths, course)).map((i) => i.message).join()).toMatch(/different level/);
  });

  it("finds a cycle", () => {
    const s = subjectWith("sec.s", [subtopic("sec.s.t.a", 1, ["sec.s.t.c"]), subtopic("sec.s.t.b", 2, ["sec.s.t.a"]), subtopic("sec.s.t.c", 3, ["sec.s.t.b"])]);
    const cycles = findCycles(indexOf(s));
    expect(cycles).toHaveLength(1);
    expect(cycles[0]![0]).toBe(cycles[0]![cycles[0]!.length - 1]);
    expect(validatePrerequisites(indexOf(s)).some((i) => i.severity === "error" && /cycle/.test(i.message))).toBe(true);
  });

  it("warns, without an error, about later subtopics with no prerequisites", () => {
    const s = subjectWith("sec.s", [subtopic("sec.s.t.a", 1), subtopic("sec.s.t.b", 2), subtopic("sec.s.t.c", 3, ["sec.s.t.a"])]);
    expect(prerequisiteCoverage(s)).toEqual({ subtopics: 3, withPrerequisites: 1, missing: ["sec.s.t.b"] });
    const issues = validatePrerequisites(indexOf(s));
    expect(issues.map((i) => i.severity)).toEqual(["warning"]);
  });
});

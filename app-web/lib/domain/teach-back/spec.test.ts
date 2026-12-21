import { describe, expect, it } from "vitest";
import { teachBackSchema } from "@/lib/content/teach-back-schema";
import { lessonSchema, toPublicLesson } from "@/lib/content/schema";
import { audienceFor, buildSpec, lessonText, teachBackOffered } from "./spec";

const subtopic = {
  id: "sec.mathematics.algebra.linear-equations",
  name: "Linear Equations",
  objectives: [
    { id: "sec.mathematics.algebra.linear-equations.o1", text: "Solve one-step and two-step linear equations" },
    { id: "sec.mathematics.algebra.linear-equations.o2", text: "Check a solution by substitution" },
  ],
};
const teachBack = teachBackSchema.parse({
  prompt: "In your own words, explain how to solve 3x + 5 = 20.",
  keyPoints: [
    { id: "kp1", text: "Do the same to both sides", accept: ["both sides"] },
    { id: "kp2", text: "Use inverse operations", accept: ["inverse"] },
    { id: "kp3", text: "Check by substituting back", accept: ["substitute"] },
  ],
});

describe("audience", () => {
  it("follows level", () => {
    expect(audienceFor({ educationLevel: "secondary", classLevel: "SS2" })).toBe("a JSS1 student");
    expect(audienceFor({ educationLevel: "secondary", classLevel: "JSS2" })).toBe("a younger cousin");
    expect(audienceFor({ educationLevel: "undergraduate", classLevel: "Year1" })).toContain("first-year");
  });
});

describe("spec", () => {
  it("uses written key points and adds the audience to the prompt", () => {
    const spec = buildSpec(subtopic, { teachBack }, "a JSS1 student", false)!;
    expect(spec.source).toBe("content");
    expect(spec.points).toHaveLength(3);
    expect(spec.prompt).toMatch(/^In your own words.*as if to a JSS1 student/);
  });

  it("falls back to objectives only when a model is available", () => {
    const spec = buildSpec(subtopic, undefined, "a JSS1 student", true)!;
    expect(spec.source).toBe("objectives");
    expect(spec.points.map((p) => p.text)).toEqual(subtopic.objectives.map((o) => o.text));
    expect(spec.points.every((p) => p.accept.length === 0)).toBe(true);
  });

  it("is hidden with no key points and no model", () => {
    expect(buildSpec(subtopic, undefined, "a JSS1 student", false)).toBeNull();
    expect(buildSpec(subtopic, { teachBack: undefined }, "a JSS1 student", false)).toBeNull();
    expect(teachBackOffered(undefined, false)).toBe(false);
    expect(teachBackOffered({ teachBack: undefined }, true)).toBe(true);
    expect(teachBackOffered({ teachBack }, false)).toBe(true);
  });

  it("gives the model the lesson's own words", () => {
    const text = lessonText({
      title: "Linear equations",
      blocks: [
        { type: "text", markdown: "Both sides stay balanced." },
        { type: "check", questionId: "q1" },
        { type: "summary", points: ["Undo + and − first.", "Check by substituting."] },
      ],
    });
    expect(text).toContain("Both sides stay balanced.");
    expect(text).toContain("- Check by substituting.");
    expect(text).not.toContain("q1");
  });
});

describe("teachBack schema", () => {
  const valid = {
    prompt: "In your own words, explain how a plant makes its food.",
    keyPoints: [
      { id: "kp1", text: "Light is absorbed by chlorophyll", ask: "What absorbs the light?", accept: ["chlorophyll"] },
      { id: "kp2", text: "Carbon dioxide enters through stomata", accept: ["stomata"] },
      { id: "kp3", text: "Water comes up from the roots", accept: ["water"] },
    ],
    commonErrors: [{ text: "Food comes from the soil", detect: ["food from the soil"], correction: "Plants make food in the leaves.", keyPoint: "kp1" }],
  };

  it("accepts a well-formed field and defaults commonErrors", () => {
    expect(teachBackSchema.safeParse(valid).success).toBe(true);
    expect(teachBackSchema.parse({ ...valid, commonErrors: undefined }).commonErrors).toEqual([]);
  });

  it("needs 3 to 6 key points", () => {
    expect(teachBackSchema.safeParse({ ...valid, keyPoints: valid.keyPoints.slice(0, 2) }).success).toBe(false);
    const seven = Array.from({ length: 7 }, (_, i) => ({ ...valid.keyPoints[0]!, id: `kp${i + 1}` }));
    expect(teachBackSchema.safeParse({ ...valid, keyPoints: seven }).success).toBe(false);
  });

  it("rejects duplicate ids, unknown key point references, empty accept lists and a follow-up that is not a question", () => {
    expect(teachBackSchema.safeParse({ ...valid, keyPoints: [valid.keyPoints[0], valid.keyPoints[0], valid.keyPoints[2]] }).success).toBe(false);
    expect(teachBackSchema.safeParse({ ...valid, commonErrors: [{ ...valid.commonErrors[0], keyPoint: "kp9" }] }).success).toBe(false);
    expect(teachBackSchema.safeParse({ ...valid, keyPoints: [{ ...valid.keyPoints[0], accept: [] }, ...valid.keyPoints.slice(1)] }).success).toBe(false);
    expect(teachBackSchema.safeParse({ ...valid, keyPoints: [{ ...valid.keyPoints[0], ask: "Say what absorbs light." }, ...valid.keyPoints.slice(1)] }).success).toBe(false);
  });

  it("is optional on a lesson and validated when present", () => {
    const lesson = {
      id: "sec.biology.plants.photosynthesis.lesson",
      subtopicId: "sec.biology.plants.photosynthesis",
      title: "Photosynthesis",
      estimatedMinutes: 10,
      objectiveIds: ["sec.biology.plants.photosynthesis.o1"],
      blocks: [
        { type: "hook", text: "Where does a plant's food come from? Not the soil." },
        { type: "text", markdown: "Plants make food in their leaves using light." },
        { type: "text", markdown: "Chlorophyll absorbs the light energy needed." },
        { type: "summary", points: ["Light is absorbed by chlorophyll.", "Food is made in leaves."] },
      ],
      provenance: { sources: [{ id: "authored", title: "Mindspark", type: "authored" }], reviewStatus: "draft" },
    };
    expect(lessonSchema.safeParse(lesson).success).toBe(true);
    expect(lessonSchema.safeParse({ ...lesson, teachBack: valid }).success).toBe(true);
    expect(lessonSchema.safeParse({ ...lesson, teachBack: { ...valid, keyPoints: [] } }).success).toBe(false);
    // The accepted phrases are marking data: a lesson reaches the browser without them.
    const parsed = lessonSchema.parse({ ...lesson, teachBack: valid });
    expect("teachBack" in toPublicLesson(parsed)).toBe(false);
    expect(toPublicLesson(parsed).blocks).toEqual(parsed.blocks);
  });
});

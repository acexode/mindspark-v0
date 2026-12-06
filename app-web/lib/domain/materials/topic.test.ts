import { describe, expect, it } from "vitest";
import { guideParts, guidePartPrompt, headed, questionsPerSection, topicSpecSchema, topicTitle } from "./topic";

describe("topicSpecSchema", () => {
  it("fills in the defaults and trims the topic", () => {
    expect(topicSpecSchema.parse({ topic: "  How the kidney filters blood " })).toEqual({ topic: "How the kidney filters blood", depth: "standard", difficulty: "mixed", questionCount: 10 });
  });

  it("rejects a topic that is empty or too long, and a question count that is not offered", () => {
    expect(topicSpecSchema.safeParse({ topic: "  " }).success).toBe(false);
    expect(topicSpecSchema.safeParse({ topic: "x".repeat(200) }).success).toBe(false);
    expect(topicSpecSchema.safeParse({ topic: "Enzymes", questionCount: 7 }).success).toBe(false);
    expect(topicSpecSchema.safeParse({ topic: "Enzymes", depth: "extreme" }).success).toBe(false);
  });
});

describe("guideParts", () => {
  it("writes more parts the deeper the guide goes, always ending with a summary", () => {
    const sizes = (["overview", "standard", "indepth"] as const).map((d) => guideParts(d).length);
    expect(sizes[0]).toBeLessThan(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
    for (const d of ["overview", "standard", "indepth"] as const) expect(guideParts(d).at(-1)?.heading).toBe("Summary");
  });
});

describe("guidePartPrompt", () => {
  const spec = topicSpecSchema.parse({ topic: "Enzymes", audience: "Year 2, MBBS" });
  const [part] = guideParts("standard");

  it("names the topic, the section and the audience, and asks for simple words", () => {
    const { system, prompt } = guidePartPrompt({ spec, part, index: 1, total: 5, written: [] });
    expect(prompt).toContain("Topic: Enzymes");
    expect(prompt).toContain("Section 1 of 5");
    expect(system).toContain("Year 2, MBBS");
    expect(system).toMatch(/simple, everyday words/);
  });

  it("lists earlier sections so they are not repeated, and fences reference text as data", () => {
    const { prompt } = guidePartPrompt({ spec, part, index: 2, total: 5, written: ["What you will learn"], reference: "Enzymes lower activation energy." });
    expect(prompt).toContain("do not repeat): What you will learn");
    expect(prompt).toContain("<reference>\nEnzymes lower activation energy.\n</reference>");
  });
});

describe("helpers", () => {
  it("puts each part under a heading line", () => {
    expect(headed({ heading: "Key ideas", brief: "", maxTokens: 1 }, "  Text.  ")).toBe("## Key ideas\nText.");
  });

  it("spreads the question target over the sections without going over six each", () => {
    expect(questionsPerSection(10, 3)).toBe(4);
    expect(questionsPerSection(20, 2)).toBe(6);
    expect(questionsPerSection(5, 0)).toBe(5);
  });

  it("capitalises the title", () => {
    expect(topicTitle("  how  the heart   beats ")).toBe("How the heart beats");
  });
});

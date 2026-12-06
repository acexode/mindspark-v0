import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { runMaterialTask } = await import("./materials");
const { tutorProviders } = await import("./providers");
const { topicSpecSchema } = await import("@/lib/domain/materials/topic");

const SENTENCE = "Enzymes are biological catalysts that speed up reactions in the body.";
let questionCalls = 0;

/** A model that writes the same sentence in every guide part, and two new questions per question request. */
function stubModel(seenPrompts: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === "string" ? init.body : "";
      seenPrompts.push(body);
      if (body.includes('"stream":true')) {
        const chunk = (delta: object, finish: string | null) => `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 0, model: "m", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
        return new Response(chunk({ role: "assistant", content: `${SENTENCE} ` }, null) + chunk({ content: "For example, think of a key and a lock." }, null) + chunk({}, "stop") + "data: [DONE]\n\n", { status: 200, headers: { "content-type": "text/event-stream" } });
      }
      const call = questionCalls++;
      const questions = [0, 1].map((n) => ({
        question: `Question ${call}-${n}: what are enzymes in the body?`,
        options: [`Catalysts ${call}-${n}`, "Hormones", "Vitamins", "Minerals"],
        answer: 0,
        explanation: "They speed up reactions.",
        evidence: SENTENCE,
      }));
      return new Response(JSON.stringify({ id: "x", object: "chat.completion", created: 0, model: "m", choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify({ questions }) }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
}

afterEach(() => {
  questionCalls = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("runMaterialTask for a topic", () => {
  it("writes the guide part by part, then makes more passes until it reaches the number of questions asked for", async () => {
    const prompts: string[] = [];
    stubModel(prompts);
    const events: { type: string; text?: string; items?: unknown[] }[] = [];
    const topic = topicSpecSchema.parse({ topic: "How enzymes work", depth: "overview", questionCount: 5 });

    const result = await runMaterialTask({ title: "How enzymes work", text: "", topic, task: "topic", providers: tutorProviders({}), emit: (e) => events.push(e) });

    // The guide has a heading per part and keeps what the model wrote.
    expect(result.guide).toMatch(/^## Overview\n/);
    expect(result.guide).toContain("## Key ideas");
    expect(result.guide).toContain("## Summary");
    expect(result.guide).toContain(SENTENCE);
    expect(events.filter((e) => e.type === "guide").length).toBeGreaterThan(3);

    // One short guide is one section, yet the student still gets all five questions they chose, and no more.
    expect(result.questions).toHaveLength(5);
    expect(new Set(result.questions?.map((q) => q.stem)).size).toBe(5);
    // Later passes tell the model what it has already written.
    expect(prompts.some((p) => p.includes("Do not repeat any of these questions"))).toBe(true);
    // The chosen difficulty reaches the model.
    expect(prompts.some((p) => p.includes("plausible"))).toBe(true);
  });

  it("refuses to run a topic task with no topic", async () => {
    const events: { type: string }[] = [];
    const result = await runMaterialTask({ title: "x", text: "", task: "topic", providers: tutorProviders({}), emit: (e) => events.push(e) });
    expect(result).toEqual({});
    expect(events.at(-1)?.type).toBe("error");
  });
});

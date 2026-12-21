import { MockLanguageModelV1 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TutorProvider } from "@/lib/server/ai/providers";
import type { TeachBackSpec } from "@/lib/domain/teach-back/types";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
const { markExplanation } = await import("./mark");

function provider(reply: string | Error): TutorProvider {
  const model = new MockLanguageModelV1({
    doGenerate: async () => {
      if (reply instanceof Error) throw reply;
      return { text: reply, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  return { name: "ollama", modelId: "test", model, timeoutMs: 1_000 };
}

const spec: TeachBackSpec = {
  subtopicId: "sec.mathematics.algebra.linear-equations",
  prompt: "Explain how to solve 3x + 5 = 20.",
  source: "content",
  points: [
    { id: "kp1", text: "Do the same to both sides", accept: ["both sides"] },
    { id: "kp2", text: "Use inverse operations", accept: ["inverse"] },
    { id: "kp3", text: "Check by substituting back", accept: ["substitute"] },
  ],
  errors: [],
};
const answer = "Take 5 from both sides so 3x = 15. Then share by 3 so x = 5.";
const input = { spec, answer, lesson: "Lesson text", audience: "a JSS1 student" };

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("markExplanation", () => {
  it("uses the model's marking, checked against the answer", async () => {
    const reply = JSON.stringify({
      points: [
        { id: "kp1", status: "covered", quote: "Take 5 from both sides" },
        { id: "kp2", status: "covered", quote: "subtract then divide" },
        { id: "kp3", status: "missing" },
      ],
      incorrect: [],
      followUp: "How could you be sure x = 5 is right?",
    });
    const out = await markExplanation({ ...input, providers: [provider(reply)] });
    expect(out).toMatchObject({ ok: true, modelFollowUp: "How could you be sure x = 5 is right?" });
    if (!out.ok) return;
    expect(out.marking.mode).toBe("ai");
    expect(out.marking.points.map((p) => p.status)).toEqual(["covered", "partly", "missing"]);
  });

  it("falls back to the quick check when no model answers", async () => {
    const out = await markExplanation({ ...input, providers: [provider(new Error("connect ECONNREFUSED"))] });
    expect(out.ok && out.marking.mode).toBe("quick");
    expect(out.ok && out.marking.points.map((p) => p.status)).toEqual(["covered", "missing", "missing"]);
  });

  it("cannot mark objective-based points without a model", async () => {
    const objectives: TeachBackSpec = { ...spec, source: "objectives", points: spec.points.map((p) => ({ ...p, accept: [] })) };
    const out = await markExplanation({ ...input, spec: objectives, providers: [provider(new Error("down"))] });
    expect(out.ok).toBe(false);
  });
});

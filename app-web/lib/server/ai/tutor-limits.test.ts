import { MockLanguageModelV1, simulateReadableStream } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TutorContext } from "@/lib/domain/tutor/fallback";
import type { TutorProvider } from "./providers";
import type { Metered } from "./usage/meter";

vi.mock("server-only", () => ({}));

/** The meter and the cache are replaced: this file checks how the tutor uses them, the store tests check them. */
const state: { metered: Metered; cache: Map<string, { reply: string; source: string }>; saved: string[] } = {
  metered: { providers: [], limited: null },
  cache: new Map(),
  saved: [],
};
vi.mock("./usage/meter", () => ({ meter: async () => state.metered }));
vi.mock("./usage/reply-cache", () => ({
  sharedReplyKey: (_feature: string, prompt: unknown) => JSON.stringify(prompt).length.toString(),
  readSharedReply: async (key: string) => (state.cache.has(key) ? { key, ...state.cache.get(key)!, feature: "tutor", promptVersion: "v" } : null),
  saveSharedReply: (entry: { key: string; reply: string; source: string }) => {
    state.saved.push(entry.reply);
    state.cache.set(entry.key, entry);
  },
}));
const { streamTutorTurn, generateTutorTurn } = await import("./tutor");

function operator(text: string): TutorProvider {
  const usage = { promptTokens: 1, completionTokens: 1 };
  return {
    name: "ai",
    modelId: "gpt-4o-mini",
    billing: "operator",
    timeoutMs: 1000,
    model: new MockLanguageModelV1({
      doGenerate: async () => ({ text, finishReason: "stop", usage, rawCall: { rawPrompt: null, rawSettings: {} } }),
      doStream: async () => ({
        stream: simulateReadableStream({ chunks: [{ type: "text-delta" as const, textDelta: text }, { type: "finish" as const, finishReason: "stop" as const, usage }] }),
        rawCall: { rawPrompt: null, rawSettings: {} },
      }),
    }),
  };
}

const context: TutorContext = {
  ageBand: "14-16",
  educationLevel: "secondary",
  subjectName: "Mathematics",
  topicName: "Algebra",
  subtopicName: "Linear equations",
  objectives: ["Solve linear equations"],
  alternateExplanation: false,
  userMessage: "Explain this simply, like I'm new to it.",
  surface: "lesson",
  mode: "explain",
  sharedReply: true,
};

const read = async (stream: ReadableStream<Uint8Array>) => new Response(stream).text();

beforeEach(() => {
  state.metered = { providers: [], limited: null };
  state.cache.clear();
  state.saved = [];
});

describe("tutor under limits", () => {
  it("falls back to the lesson's own guidance and says why, without failure notes", async () => {
    state.metered = { providers: [], limited: "student" };
    const turn = await streamTutorTurn({ ...context, sharedReply: false, userMessage: "How do I solve linear equations here?" });
    expect(turn).toMatchObject({ source: "fallback", limited: "student" });
    expect(turn.note).toBeUndefined();
    expect((await read(turn.stream)).length).toBeGreaterThan(20);

    const reply = await generateTutorTurn({ ...context, sharedReply: false, userMessage: "How do I solve linear equations here?" });
    expect(reply).toMatchObject({ source: "fallback", limited: "student" });
  });
});

describe("shared replies", () => {
  it("saves a complete online reply to a shared turn, then serves it to the next student even past their limit", async () => {
    state.metered = { providers: [operator("Linear equations balance both sides.")], limited: null };
    const first = await streamTutorTurn(context);
    expect(await read(first.stream)).toBe("Linear equations balance both sides.");
    expect(state.saved).toEqual(["Linear equations balance both sides."]);

    state.metered = { providers: [], limited: "student" };
    const second = await streamTutorTurn(context);
    expect(second).toMatchObject({ source: "ai" });
    expect(second.limited).toBeUndefined();
    expect(await read(second.stream)).toBe("Linear equations balance both sides.");
  });

  it("never saves a turn that holds anything of the student's", async () => {
    state.metered = { providers: [operator("A reply.")], limited: null };
    await read((await streamTutorTurn({ ...context, sharedReply: undefined, userMessage: "How do linear equations balance?" })).stream);
    await generateTutorTurn({ ...context, sharedReply: undefined, userMessage: "How do linear equations balance?" });
    expect(state.saved).toEqual([]);
  });
});

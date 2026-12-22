import { describe, expect, it } from "vitest";
import { MockLanguageModelV1, simulateReadableStream } from "ai/test";
import { streamText, type LanguageModelV1StreamPart } from "ai";
import { countedStream, meteredModel, type CallUsage } from "./metered-model";

const delta = (textDelta: string): LanguageModelV1StreamPart => ({ type: "text-delta", textDelta });
const finish: LanguageModelV1StreamPart = { type: "finish", finishReason: "stop", usage: { promptTokens: 40, completionTokens: 7 } };

function source(parts: LanguageModelV1StreamPart[], { hang = false, failAfter = -1 } = {}) {
  let i = 0;
  return new ReadableStream<LanguageModelV1StreamPart>({
    pull(controller) {
      if (i === failAfter) return controller.error(new Error("aborted"));
      if (i < parts.length) return controller.enqueue(parts[i++]);
      if (!hang) controller.close();
      return new Promise(() => undefined); // the provider is still "thinking"
    },
  });
}

async function drain(stream: ReadableStream<LanguageModelV1StreamPart>, take = Infinity) {
  const reader = stream.getReader();
  for (let n = 0; n < take; n++) {
    const { done } = await reader.read();
    if (done) return reader;
  }
  return reader;
}

describe("countedStream", () => {
  it("reports the provider's own counts once, at the finish part", async () => {
    const calls: Array<[unknown, number]> = [];
    await drain(countedStream(source([delta("Hello"), delta(" there"), finish]), (u, c) => calls.push([u, c])));
    expect(calls).toEqual([[{ promptTokens: 40, completionTokens: 7 }, 11]]);
  });

  it("reports what was streamed when the reader cancels part-way (the student pressed Stop)", async () => {
    const calls: Array<[unknown, number]> = [];
    const reader = await drain(countedStream(source([delta("Half a "), delta("reply")], { hang: true }), (u, c) => calls.push([u, c])), 2);
    await reader.cancel("stopped");
    expect(calls).toEqual([[undefined, 12]]);
  });

  it("reports what was streamed when the request is aborted after some text", async () => {
    const calls: Array<[unknown, number]> = [];
    const reader = countedStream(source([delta("Some text")], { failAfter: 1 }), (u, c) => calls.push([u, c])).getReader();
    await reader.read();
    await expect(reader.read()).rejects.toThrow("aborted");
    expect(calls).toEqual([[undefined, 9]]);
  });

  it("does not report a call that failed before any text", async () => {
    const calls: unknown[] = [];
    const reader = countedStream(source([], { failAfter: 0 }), (u) => calls.push(u)).getReader();
    await expect(reader.read()).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  it("reports a stream that ends without a finish part, from its characters", async () => {
    const calls: Array<[unknown, number]> = [];
    await drain(countedStream(source([delta("abc")]), (u, c) => calls.push([u, c])));
    expect(calls).toEqual([[undefined, 3]]);
  });
});

describe("meteredModel through streamText", () => {
  it("records a reply the caller abandons part-way, with estimated counts", async () => {
    const usages: CallUsage[] = [];
    const controller = new AbortController();
    const model = meteredModel(
      new MockLanguageModelV1({
        // Like a real fetch: aborting the request errors the body part-way.
        doStream: async ({ abortSignal }) => {
          const body = simulateReadableStream({ chunks: [delta("One "), delta("two "), delta("three "), finish], chunkDelayInMs: 30 });
          const reader = body.getReader();
          const stream = new ReadableStream<LanguageModelV1StreamPart>({
            async pull(c) {
              if (abortSignal?.aborted) return c.error(new Error("aborted"));
              const next = await reader.read();
              if (abortSignal?.aborted) return c.error(new Error("aborted"));
              if (next.done) c.close();
              else c.enqueue(next.value);
            },
          });
          return { stream, rawCall: { rawPrompt: null, rawSettings: {} } };
        },
      }),
      (u) => usages.push(u),
    );
    const result = streamText({ model, prompt: "Explain fractions", abortSignal: controller.signal });
    const chunks = result.textStream[Symbol.asyncIterator]();
    await chunks.next();
    controller.abort();
    await chunks.return?.();
    await new Promise((r) => setTimeout(r, 120));
    expect(usages).toHaveLength(1);
    expect(usages[0].estimated).toBe(true);
    expect(usages[0].outputTokens).toBeGreaterThan(0);
  });
});

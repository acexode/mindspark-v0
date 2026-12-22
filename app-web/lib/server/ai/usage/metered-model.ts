import { wrapLanguageModel, type LanguageModelV1, type LanguageModelV1StreamPart } from "ai";
import { estimateTokens } from "@/lib/domain/ai-usage/prices";

export interface CallUsage {
  inputTokens: number;
  outputTokens: number;
  /** True when the provider sent no usage and the counts were estimated from characters. */
  estimated: boolean;
}

type ProviderUsage = { promptTokens: number; completionTokens: number } | undefined;

const known = (n: number | undefined): n is number => typeof n === "number" && Number.isFinite(n);

function toUsage(usage: ProviderUsage, promptChars: () => number, outputChars: number): CallUsage {
  if (usage && known(usage.promptTokens) && known(usage.completionTokens)) {
    return { inputTokens: usage.promptTokens, outputTokens: usage.completionTokens, estimated: false };
  }
  return { inputTokens: estimateTokens(promptChars()), outputTokens: estimateTokens(outputChars), estimated: true };
}

/**
 * The model, unchanged, except that every finished call reports its token use to `onUsage`. Prompt and reply text
 * never leave this function: only counts (or, when a provider sends none, counts estimated from lengths).
 * A call that fails before any text arrives is not reported. One that is stopped part-way (the student presses
 * Stop, the tutor gives up after a stall, the connection drops) is reported once, with the text streamed so far.
 */
export function meteredModel(model: LanguageModelV1, onUsage: (usage: CallUsage) => void): LanguageModelV1 {
  return wrapLanguageModel({
    model,
    middleware: {
      wrapGenerate: async ({ doGenerate, params }) => {
        const result = await doGenerate();
        onUsage(toUsage(result.usage, () => JSON.stringify(params.prompt).length, result.text?.length ?? 0));
        return result;
      },
      wrapStream: async ({ doStream, params }) => {
        const { stream, ...rest } = await doStream();
        return { stream: countedStream(stream, (usage, chars) => onUsage(toUsage(usage, () => JSON.stringify(params.prompt).length, chars))), ...rest };
      },
    },
  });
}

/**
 * Passes the parts through, counting reply characters, and reports exactly once: at the provider's finish part, at
 * the end of the stream, when the reader cancels it (a TransformStream has no cancel hook, hence the wrapper), or
 * when it errors after some text was streamed. The prompt was paid for even when the reply is cut short.
 */
export function countedStream(
  stream: ReadableStream<LanguageModelV1StreamPart>,
  report: (usage: ProviderUsage, chars: number) => void,
): ReadableStream<LanguageModelV1StreamPart> {
  const reader = stream.getReader();
  let chars = 0;
  let reported = false;
  const once = (usage: ProviderUsage) => {
    if (reported) return;
    reported = true;
    report(usage, chars);
  };
  return new ReadableStream<LanguageModelV1StreamPart>({
    async pull(controller) {
      let next: ReadableStreamReadResult<LanguageModelV1StreamPart>;
      try {
        next = await reader.read();
      } catch (error) {
        if (chars > 0) once(undefined);
        controller.error(error);
        return;
      }
      if (next.done) {
        once(undefined);
        controller.close();
        return;
      }
      const part = next.value;
      if (part.type === "text-delta") chars += part.textDelta.length;
      if (part.type === "finish") once(part.usage);
      controller.enqueue(part);
    },
    async cancel(reason) {
      once(undefined);
      await reader.cancel(reason).catch(() => undefined);
    },
  });
}

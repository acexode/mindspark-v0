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
 * A call that fails is not reported; one that is stopped part-way is reported with what was streamed.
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
        let chars = 0;
        let reported = false;
        const report = (usage: ProviderUsage) => {
          if (reported) return;
          reported = true;
          onUsage(toUsage(usage, () => JSON.stringify(params.prompt).length, chars));
        };
        const counted = stream.pipeThrough(
          new TransformStream<LanguageModelV1StreamPart, LanguageModelV1StreamPart>({
            transform(part, controller) {
              if (part.type === "text-delta") chars += part.textDelta.length;
              if (part.type === "finish") report(part.usage);
              controller.enqueue(part);
            },
            flush() {
              report(undefined);
            },
          }),
        );
        return { stream: counted, ...rest };
      },
    },
  });
}

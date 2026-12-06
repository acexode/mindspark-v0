import "server-only";
import { guidePartPrompt, guideParts, headed, type TopicSpec } from "@/lib/domain/materials/topic";
import type { MaterialEvent, Providers } from "./materials";
import { streamExplanation } from "./materials";
import type { ProviderName } from "./providers";

interface Args {
  spec: TopicSpec;
  reference?: string;
  providers: Providers;
  emit: (event: MaterialEvent) => void;
  signal?: AbortSignal;
}

/**
 * Writes a study guide one part at a time (objectives, key ideas, examples…), so a small model stays on one job.
 * Returns the whole guide and who wrote it, or null after reporting why nothing could be written.
 * A guide that stops part-way is kept, because the parts before it are still good.
 */
export async function writeGuide({ spec, reference, providers, emit, signal }: Args): Promise<{ guide: string; source: ProviderName } | null> {
  const parts = guideParts(spec.depth);
  const sections: string[] = [];
  const written: string[] = [];
  let source: ProviderName | null = null;

  for (const [i, part] of parts.entries()) {
    if (signal?.aborted) break;
    emit({ type: "guide_part", index: i + 1, total: parts.length });
    const prefix = `${i > 0 ? "\n\n" : ""}## ${part.heading}\n`;
    emit({ type: "guide", text: prefix });
    let body = "";
    const by = await streamExplanation(
      providers,
      guidePartPrompt({ spec, part, index: i + 1, total: parts.length, written, reference }),
      signal,
      (chunk) => {
        body += chunk;
        emit({ type: "guide", text: chunk });
      },
      part.maxTokens,
    );
    if (!by || !body.trim()) break;
    source = by;
    sections.push(headed(part, body));
    written.push(part.heading);
  }

  if (sections.length === 0 || !source) {
    if (!signal?.aborted) emit({ type: "error", message: "The study guide could not be written. Check that a model is available, then try again." });
    return null;
  }
  return { guide: sections.join("\n\n"), source };
}

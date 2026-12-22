import type { TutorRequest } from "@/features/tutor/server/request";
import type { SkillOfflineState } from "@/lib/domain/skills/dialogue";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { decodeAsideLinks, type TutorAsideLink } from "@/lib/domain/tutor/aside-links";

export type TutorSource = "ollama" | "cloud" | "ai" | "fallback" | "scope";

export interface StreamResult {
  source: TutorSource;
  /** Set when a dialogue skill ran without a model ("plan" or "needs-model"). */
  skillState?: SkillOfflineState;
  /** The reply fell back because today's allowance (or the app's daily ceiling) was used up. */
  limited?: LimitKind;
  /** Links chosen by code to show under the reply. */
  links?: TutorAsideLink[];
}

const OFFLINE_TEXT = "I can't reach the tutor right now. Check your connection and try again.";
const SKILL_STATES: readonly string[] = ["plan", "needs-model"];
const LIMIT_KINDS: readonly string[] = ["student", "global"];

/**
 * Posts to the streaming route and reports the growing reply through `onText`.
 * Resolves with the provider that answered; a network failure resolves as "fallback"
 * with a plain message so the panel never throws.
 */
export async function streamReply(
  request: TutorRequest,
  onText: (text: string) => void,
  onNote?: (note: string) => void,
): Promise<StreamResult> {
  try {
    const response = await fetch("/api/v1/tutor/stream", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok || !response.body) throw new Error("tutor request failed");

    const source = (response.headers.get("x-tutor-source") as TutorSource | null) ?? "fallback";
    const state = response.headers.get("x-skill-state");
    const skillState = state && SKILL_STATES.includes(state) ? (state as SkillOfflineState) : undefined;
    const limit = response.headers.get("x-tutor-limit");
    const limited = limit && LIMIT_KINDS.includes(limit) ? (limit as LimitKind) : undefined;
    const note = response.headers.get("x-tutor-note");
    const links = decodeAsideLinks(response.headers.get("x-tutor-links"));
    if (note && onNote) onNote(decodeURIComponent(note));
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += value;
      onText(text);
    }
    return { source, skillState, limited, links };
  } catch {
    onText(OFFLINE_TEXT);
    return { source: "fallback" };
  }
}

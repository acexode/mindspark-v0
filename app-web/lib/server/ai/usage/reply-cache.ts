import "server-only";
import { createHash } from "node:crypto";
import type { AiFeature } from "@/lib/domain/ai-usage/limits";
import { replyCacheRepo } from "./store";
import type { CachedReply } from "./reply-cache-repo";

/**
 * Replies that are the same for every student. Only a caller that has checked its prompt holds no student-specific
 * text (their words, memory, history, answers they typed) may use this; see `isSharedReplyTurn`. The key is a hash
 * of the feature and the whole prompt, so an edited lesson, a new prompt version or another tone is a new entry.
 *
 * A hit costs nothing, so it is served even when the student's allowance or the daily ceiling is used up.
 */
export const REPLY_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60_000;

export function sharedReplyKey(feature: AiFeature, prompt: unknown): string {
  return createHash("sha256").update(feature).update("\u0000").update(JSON.stringify(prompt)).digest("hex");
}

export async function readSharedReply(key: string): Promise<CachedReply | null> {
  try {
    return await replyCacheRepo().get(key, REPLY_CACHE_MAX_AGE_MS);
  } catch (error) {
    console.warn(`[reply-cache] read failed: ${error instanceof Error ? error.name : "unknown error"}`);
    return null;
  }
}

/** About one write in this many also drops entries past their age, so the table never needs a separate job. */
const PRUNE_EVERY = 200;

export function saveSharedReply(entry: CachedReply): void {
  void replyCacheRepo()
    .put(entry)
    .then(() => (Math.random() * PRUNE_EVERY < 1 ? replyCacheRepo().prune(REPLY_CACHE_MAX_AGE_MS) : 0))
    .catch((error: unknown) => console.warn(`[reply-cache] write failed: ${error instanceof Error ? error.name : "unknown error"}`));
}

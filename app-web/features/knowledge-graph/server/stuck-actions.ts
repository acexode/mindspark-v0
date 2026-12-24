"use server";

import { ID_PATTERNS } from "@/lib/content/schema";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { stuckOffers, type StuckOffer } from "@/lib/server/knowledge-graph/service";

/** A session is never longer than this; anything more is not from one. */
const MAX_IDS = 60;

/**
 * After a practice set, a quiz, a notebook review or a lesson's checks: Why am I stuck? for the subtopics the session left low, when
 * something earlier looks like the cause. Reads mastery only; changes nothing.
 */
export async function stuckAfterSession(subtopicIds: unknown): Promise<StuckOffer[]> {
  if (!Array.isArray(subtopicIds)) return [];
  const ids = subtopicIds.filter((id): id is string => typeof id === "string" && ID_PATTERNS.subtopic.test(id)).slice(0, MAX_IDS);
  if (ids.length === 0) return [];
  return stuckOffers(await readProfileOrDefault(), ids);
}

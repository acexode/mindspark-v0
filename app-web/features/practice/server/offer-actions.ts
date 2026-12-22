"use server";

import { ID_PATTERNS } from "@/lib/content/schema";
import { afterGoodPractice, type PracticeOffer } from "@/lib/server/practice/offer";
import { readProfileOrDefault } from "@/lib/server/profile/store";

/** What to do next with a topic the student has just done well on: at most one thing. */
export async function offerAfterPractice(topicId: unknown): Promise<PracticeOffer | null> {
  if (typeof topicId !== "string" || !ID_PATTERNS.topic.test(topicId)) return null;
  return afterGoodPractice(await readProfileOrDefault(), topicId);
}

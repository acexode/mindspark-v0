import "server-only";
import { walkedThrough } from "@/lib/domain/worked-examples/walked";
import { readEvidence } from "@/lib/server/evidence/store";
import { currentSessionId } from "@/lib/server/profile/store";

/** The worked examples in a subject this student has walked through to the end (from the evidence log). */
export async function walkedExampleIds(subjectId: string): Promise<Set<string>> {
  const profileId = await currentSessionId();
  if (!profileId) return new Set();
  try {
    return walkedThrough(await readEvidence(profileId, { kinds: ["worked-example"], subjectId }));
  } catch {
    return new Set(); // a mark on a card is not worth failing the page for
  }
}

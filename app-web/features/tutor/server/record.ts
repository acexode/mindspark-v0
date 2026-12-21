import "server-only";
import { tutorEventMode } from "@/lib/domain/learning-memory/strategy";
import type { TutorContext } from "@/lib/domain/tutor/fallback";
import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId } from "@/lib/server/profile/store";
import type { TutorReply } from "@/lib/server/ai/tutor";

/**
 * One `tutor` event per answered turn about a subtopic: which subtopic and how the tutor helped, nothing the
 * student or the tutor wrote. Learning memory reads it to say what helped. A redirected (off-topic) message is
 * not a tutor turn and is not recorded. Never throws.
 */
export async function recordTutorTurn(context: TutorContext, source: TutorReply["source"], now = new Date()): Promise<void> {
  if (source === "scope" || !context.subtopicId) return;
  const mode = tutorEventMode({
    alternateExplanation: context.alternateExplanation,
    mode: context.mode,
    skillId: context.skill?.id,
    onQuestion: Boolean(context.question),
  });
  await logEvidence(await currentSessionId(), [{ k: "tutor", at: now.toISOString(), sub: context.subtopicId, mode }]);
}

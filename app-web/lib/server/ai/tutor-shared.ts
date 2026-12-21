import type { EducationLevel } from "@/lib/domain/student/types";
import type { TutorContext } from "@/lib/domain/tutor/fallback";
import { TRUNCATION_NOTICE } from "@/lib/domain/tutor/guarded-stream";

export const levelOf = (context: Pick<TutorContext, "educationLevel">): EducationLevel =>
  context.educationLevel === "undergraduate" ? "undergraduate" : "secondary";

/**
 * Passes a streamed reply through unchanged and, once it has ended complete, hands the whole text to `onComplete`
 * (to be shared with other students). A reply that was cut off, stalled or cancelled is never handed on.
 */
export function sharedReplyTee(stream: ReadableStream<Uint8Array>, onComplete: (reply: string) => void): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  let text = "";
  return stream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        text += decoder.decode(chunk, { stream: true });
        controller.enqueue(chunk);
      },
      flush() {
        text += decoder.decode();
        const reply = text.trim();
        if (reply && !text.endsWith(TRUNCATION_NOTICE)) onComplete(reply);
      },
    }),
  );
}

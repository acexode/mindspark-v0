import type { TutorLaunch } from "./ask-tutor-panel";

/** What another part of the lesson page can ask the tutor drawer to do as it opens. */
export type LessonTutorRequest = Omit<TutorLaunch, "nonce">;

export const LESSON_TUTOR_EVENT = "tutor:open";

/**
 * Opens the lesson's tutor drawer from anywhere on the page (the reading bar, the
 * selection menu). The drawer lives in LessonTutor, so this goes by event.
 */
export function openLessonTutor(request: LessonTutorRequest = {}) {
  window.dispatchEvent(new CustomEvent<LessonTutorRequest>(LESSON_TUTOR_EVENT, { detail: request }));
}

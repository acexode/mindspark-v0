import { subtopicOf, topicOf } from "./ids";

/** Different questions a whole-topic practice needs before its score can open the next topic. */
export const CHECKPOINT_ANSWERS = 8;

/**
 * The score of a finished whole-topic practice, in percent, or null when it was too short to say. The device uses it to
 * open the next topic straight away and the server uses it again when the answers arrive, so the two agree.
 *
 * Short means fewer than eight different questions, or fewer than there are, when the lessons practised hold less.
 */
export function checkpointScore(topicId: string, answers: Readonly<Record<string, boolean>>, questionsIn: (subtopicId: string) => number): number | null {
  const own = Object.entries(answers).filter(([questionId]) => topicOf(questionId) === topicId);
  if (own.length === 0) return null;
  const available = [...new Set(own.map(([questionId]) => subtopicOf(questionId)))].reduce((sum, id) => sum + questionsIn(id), 0);
  if (own.length < Math.min(CHECKPOINT_ANSWERS, available)) return null;
  return Math.round((own.filter(([, right]) => right).length / own.length) * 100);
}

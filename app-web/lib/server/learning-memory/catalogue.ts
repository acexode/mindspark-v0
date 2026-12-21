import "server-only";
import { getLesson, getMisconception, getQuestionById, getSubtopic } from "@/lib/content/loader";
import type { MemoryCatalogue } from "@/lib/domain/learning-memory/types";

/**
 * The content lookups learning memory needs, from the content on disk. Misconceptions are read from the answer
 * key here, on the server; only their student-facing names reach a page or a prompt.
 */
export const contentCatalogue: MemoryCatalogue = {
  subtopicName: (id) => getSubtopic(id)?.subtopic.name ?? null,
  misconceptionName: (id) => getMisconception(id)?.name ?? null,
  misconceptionFor: (questionId, optionId) => getQuestionById(questionId)?.optionMisconceptions?.[optionId] ?? null,
  keyPointText: (subtopicId, pointId) => {
    const written = getLesson(subtopicId)?.teachBack?.keyPoints.find((p) => p.id === pointId);
    if (written) return written.text;
    // Without written key points, Teach Me Back marks against the objectives, numbered kp1, kp2...
    const index = /^kp(\d+)$/.exec(pointId);
    const objective = index ? getSubtopic(subtopicId)?.subtopic.objectives[Number(index[1]) - 1] : undefined;
    return objective?.text ?? null;
  },
};

import type { Question } from "./schema";
import type { Lab } from "./lab-schema";
import { getContentIndex, idSlug } from "./loader";

export function getLab(id: string): Lab | null {
  return getContentIndex().labById.get(id) ?? null;
}

export function getLabsForSubject(subjectId: string): Lab[] {
  // Optional chaining: test doubles of the content index often leave the lab maps out.
  return getContentIndex().labsBySubjectId?.get(subjectId) ?? [];
}

/** Labs linked to any subtopic of a topic, for the topic page. */
export function getLabsForTopic(topicId: string): Lab[] {
  const subject = topicId.split(".").slice(0, 2).join(".");
  return getLabsForSubject(subject).filter((lab) => lab.subtopicIds.some((id) => id.startsWith(`${topicId}.`)));
}

/** The lab at `/labs/<subject-slug>/<lab-slug>`. */
export function resolveLab(subjectSlug: string, labSlug: string): Lab | null {
  for (const lab of getContentIndex().labById.values()) {
    if (idSlug(lab.subjectId) === subjectSlug && idSlug(lab.id) === labSlug) return lab;
  }
  return null;
}

export function labHref(lab: Pick<Lab, "id" | "subjectId">): string {
  return `/labs/${idSlug(lab.subjectId)}/${idSlug(lab.id)}`;
}

/**
 * Whether a bank question is about this experiment, so its feedback can offer "Try this experiment": a WAEC or NECO
 * question, in one of the lab's subtopics, whose stem names the apparatus or the measurement ("pendulum", "titre").
 * Words match at the start of a word, any case, so "titre" finds "titres" but not "subtitre".
 */
export function labMatchesQuestion(lab: Pick<Lab, "subtopicIds" | "practiceMatch">, question: Pick<Question, "subtopicId" | "stem" | "examMeta">): boolean {
  if (question.examMeta.board !== "WAEC" && question.examMeta.board !== "NECO") return false;
  if (!lab.subtopicIds.includes(question.subtopicId)) return false;
  return lab.practiceMatch.some((word) => new RegExp(`(^|[^a-z])${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(question.stem));
}

/** The first lab that matches a question, if any. */
export function labForQuestion(question: Pick<Question, "subtopicId" | "stem" | "examMeta">): Lab | null {
  const subject = question.subtopicId.split(".").slice(0, 2).join(".");
  return getLabsForSubject(subject).find((lab) => labMatchesQuestion(lab, question)) ?? null;
}

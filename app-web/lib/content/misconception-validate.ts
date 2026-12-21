import type { ContentIndex } from "./loader";
import { ID_PATTERNS, type Question } from "./schema";

export interface MisconceptionIssue {
  scope: string;
  message: string;
}

type IndexView = Pick<
  ContentIndex,
  | "subjects"
  | "subtopicById"
  | "lessonBySubtopicId"
  | "questionById"
  | "questionsBySubtopicId"
  | "misconceptionById"
  | "misconceptionsBySubjectId"
>;

/**
 * Reference checks for the misconception catalogues and for every question's
 * `optionMisconceptions`. The schema checks id shapes; this checks that what
 * the ids point at exists and fits together.
 */
export function validateMisconceptions(index: IndexView): MisconceptionIssue[] {
  const issues: MisconceptionIssue[] = [];
  const lessonIds = new Set([...index.lessonBySubtopicId.values()].map((lesson) => lesson.id));

  for (const [subjectId, catalogue] of index.misconceptionsBySubjectId) {
    const seen = new Set<string>();
    for (const misconception of catalogue) {
      const scope = misconception.id;
      const report = (message: string) => issues.push({ scope, message });

      if (seen.has(misconception.id)) report("Duplicate misconception id");
      seen.add(misconception.id);
      if (!ID_PATTERNS.misconception.test(misconception.id)) report("Malformed misconception id");

      const subtopics = new Set(misconception.subtopicIds);
      for (const subtopicId of misconception.subtopicIds) {
        const entry = index.subtopicById.get(subtopicId);
        if (!entry) report(`Unknown subtopic: ${subtopicId}`);
        else if (entry.subject.id !== subjectId) report(`Subtopic ${subtopicId} is not in ${subjectId}`);
      }

      for (const lessonId of misconception.remedy.lessonIds) {
        if (!lessonIds.has(lessonId)) report(`Unknown lesson: ${lessonId}`);
      }

      for (const questionId of misconception.remedy.probeQuestionIds) {
        const question = index.questionById.get(questionId);
        if (!question) {
          report(`Unknown probe question: ${questionId}`);
          continue;
        }
        if (!subtopics.has(question.subtopicId)) {
          report(`Probe question ${questionId} is in ${question.subtopicId}, which the misconception does not list`);
        }
        if (!Object.values(question.optionMisconceptions ?? {}).includes(misconception.id)) {
          report(`Probe question ${questionId} has no wrong option mapped to this misconception`);
        }
      }
    }
  }

  for (const subject of index.subjects) {
    for (const topic of subject.topics) {
      for (const subtopic of topic.subtopics) {
        for (const question of index.questionsBySubtopicId.get(subtopic.id) ?? []) {
          if (question.optionMisconceptions) checkOptionMap(question, subject.id, index, issues);
        }
      }
    }
  }

  return issues;
}

function checkOptionMap(question: Question, subjectId: string, index: IndexView, issues: MisconceptionIssue[]): void {
  const scope = question.id;
  const optionIds = new Set((question.options ?? []).map((o) => o.id));
  const correct = new Set([question.correctOptionId, ...(question.correctOptionIds ?? [])].filter(Boolean));

  for (const [optionId, misconceptionId] of Object.entries(question.optionMisconceptions ?? {})) {
    if (!optionIds.has(optionId)) {
      issues.push({ scope, message: `optionMisconceptions names option "${optionId}", which the question does not have` });
    }
    if (correct.has(optionId)) {
      issues.push({ scope, message: `optionMisconceptions maps the correct option "${optionId}"` });
    }
    const misconception = index.misconceptionById.get(misconceptionId);
    if (!misconception || !misconceptionId.startsWith(`${subjectId}.mc.`)) {
      issues.push({ scope, message: `Option "${optionId}": ${misconceptionId} is not in the ${subjectId} catalogue` });
    } else if (!misconception.subtopicIds.includes(question.subtopicId)) {
      issues.push({ scope, message: `Option "${optionId}": ${misconceptionId} does not list ${question.subtopicId}` });
    }
  }
}

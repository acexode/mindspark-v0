import { buildContentIndex, type ContentIndex } from "./loader";
import { isPlaceholderExplanation, namesOptionLetter } from "./explanations";
import { ID_PATTERNS } from "./schema";
import { validateIgcse } from "./igcse";
import { validateSsce } from "./ssce";
import { validateUtme } from "./utme";
import { validateRevisionCards } from "./revision-validate";
import { validatePreparedSkills } from "./skills-validate";
import { validateMisconceptions } from "./misconception-validate";
import { validatePrerequisites } from "./prerequisite-validate";
import { validateTeachBack } from "./teach-back-validate";
import { validateWorkedExamples } from "./examples-validate";
import { validateLabs } from "./lab-validate";
import { validateConstructions } from "./construction-validate";
import { validateChallenges } from "./challenge-validate";
import { validateGradingScales } from "./grading-scales";

export interface ValidationIssue {
  severity: "error" | "warning";
  scope: string;
  message: string;
}

export interface TierRequirement {
  subjectId: string;
  tier: "A" | "B" | "C";
  minTopics: number;
  minSubtopics: number;
  /** Lessons required per subtopic (A) or per topic (B/C). */
  lessonRule: "per-subtopic" | "per-topic";
  minQuestionsPerSubtopic: number;
}

/**
 * Tier targets from docs/mindspark-build-guide.md §6.2.
 * Tier A subjects must be fully learnable; Tier B must be fully navigable.
 */
export const TIER_REQUIREMENTS: TierRequirement[] = [
  { subjectId: "sec.mathematics", tier: "A", minTopics: 8, minSubtopics: 24, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 8 },
  { subjectId: "sec.igcse-mathematics", tier: "A", minTopics: 10, minSubtopics: 64, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 12 },
  { subjectId: "sec.english", tier: "A", minTopics: 8, minSubtopics: 24, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 8 },
  { subjectId: "sec.physics", tier: "A", minTopics: 8, minSubtopics: 24, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 8 },
  { subjectId: "sec.biology", tier: "A", minTopics: 8, minSubtopics: 24, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 8 },
  { subjectId: "sec.chemistry", tier: "B", minTopics: 8, minSubtopics: 20, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
  { subjectId: "sec.economics", tier: "B", minTopics: 6, minSubtopics: 18, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
  { subjectId: "sec.government", tier: "B", minTopics: 6, minSubtopics: 18, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
  { subjectId: "sec.accounting", tier: "B", minTopics: 6, minSubtopics: 18, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
  { subjectId: "sec.commerce", tier: "B", minTopics: 6, minSubtopics: 18, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
  { subjectId: "sec.marketing", tier: "B", minTopics: 6, minSubtopics: 18, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
  { subjectId: "ug.computer-science", tier: "C", minTopics: 4, minSubtopics: 12, lessonRule: "per-subtopic", minQuestionsPerSubtopic: 5 },
];

export interface ValidationResult {
  issues: ValidationIssue[];
  errorCount: number;
  warningCount: number;
  index: ContentIndex;
}

/**
 * Cross-file integrity checks. Schema validity is already enforced by the
 * loader; this catches broken references and unmet content targets.
 */
const CONTROL_CHARACTER = /[\u0000-\u0008\u000b-\u001f]/;
/** Maths regions MathText renders, plus code, which may hold backslashes legitimately. */
const DELIMITED = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$]*\$|`{3}[\s\S]*?`{3}|`[^`]*`/g;
/** A LaTeX command (or escaped brace) left outside any maths region shows up as raw code. */
export function hasBareLatex(text: string): boolean {
  return /\\[a-zA-Z{}]/.test(text.replace(DELIMITED, ""));
}

export function validateContent(options: { enforceTiers?: boolean } = {}): ValidationResult {
  const index = buildContentIndex();
  const issues: ValidationIssue[] = [];

  for (const error of index.errors) {
    issues.push({ severity: "error", scope: error.file, message: error.message });
  }

  const seenIds = new Set<string>();
  const seenStems = new Map<string, Set<string>>();

  for (const subject of index.subjects) {
    assertUnique(subject.id, "subject", issues, seenIds);

    for (const programmeSlug of subject.programmes ?? []) {
      if (!index.programmeBySlug.has(programmeSlug)) {
        issues.push({ severity: "error", scope: subject.id, message: `Unknown programme: ${programmeSlug}` });
      }
    }

    if (subject.level === "undergraduate" && (!subject.courseCode || !subject.creditUnits || !subject.semester)) {
      issues.push({
        severity: "warning",
        scope: subject.id,
        message: "Undergraduate course should declare courseCode, creditUnits and semester",
      });
    }

    for (const topic of subject.topics) {
      assertUnique(topic.id, "topic", issues, seenIds);

      if (!topic.id.startsWith(`${subject.id}.`)) {
        issues.push({ severity: "error", scope: topic.id, message: `Topic id must be namespaced under ${subject.id}` });
      }
      if (topic.id === `${subject.id}.mc`) {
        issues.push({ severity: "error", scope: topic.id, message: "Topic slug \"mc\" is reserved for misconception ids" });
      }

      for (const subtopic of topic.subtopics) {
        assertUnique(subtopic.id, "subtopic", issues, seenIds);

        if (!subtopic.id.startsWith(`${topic.id}.`)) {
          issues.push({ severity: "error", scope: subtopic.id, message: `Subtopic id must be namespaced under ${topic.id}` });
        }

        for (const prerequisite of subtopic.prerequisites) {
          if (!index.subtopicById.has(prerequisite)) {
            issues.push({ severity: "error", scope: subtopic.id, message: `Prerequisite not found: ${prerequisite}` });
          }
          if (prerequisite === subtopic.id) {
            issues.push({ severity: "error", scope: subtopic.id, message: "Subtopic cannot be its own prerequisite" });
          }
        }

        for (const objective of subtopic.objectives) {
          if (!objective.id.startsWith(`${subtopic.id}.o`)) {
            issues.push({ severity: "error", scope: objective.id, message: `Objective must be namespaced under ${subtopic.id}` });
          }
        }

        const objectiveIds = new Set(subtopic.objectives.map((o) => o.id));

        const lesson = index.lessonBySubtopicId.get(subtopic.id);
        if (lesson) {
          for (const objectiveId of lesson.objectiveIds) {
            if (!objectiveIds.has(objectiveId)) {
              issues.push({ severity: "error", scope: lesson.id, message: `Lesson references unknown objective: ${objectiveId}` });
            }
          }
          for (const block of lesson.blocks) {
            if (block.type === "check" && !index.questionById.has(block.questionId)) {
              issues.push({ severity: "error", scope: lesson.id, message: `check block references unknown question: ${block.questionId}` });
            }
          }
        }

        const questions = index.questionsBySubtopicId.get(subtopic.id) ?? [];
        const stems = seenStems.get(subtopic.id) ?? new Set<string>();
        for (const question of questions) {
          assertUnique(question.id, "question", issues, seenIds);

          // "The correct answer is X." tells a student who got it wrong nothing they could not already see.
          if (isPlaceholderExplanation(question.explanation)) {
            issues.push({ severity: "error", scope: question.id, message: "Placeholder explanation: it restates the answer instead of explaining why" });
          }

          // A lost backslash in JSON ("\frac" written as "\f" + "rac") leaves a control character that renders as garbage.
          const texts = [question.stem, question.explanation, ...(question.options ?? []).map((o) => o.text), ...Object.values(question.distractorRationale ?? {})];
          if (texts.some((t) => typeof t === "string" && CONTROL_CHARACTER.test(t))) {
            issues.push({ severity: "error", scope: question.id, message: "Control character in question text (a LaTeX backslash was lost: \\f, \\t, \\b or \\r)" });
          }
          if (texts.some((t) => typeof t === "string" && hasBareLatex(t))) {
            issues.push({ severity: "error", scope: question.id, message: "LaTeX outside maths markers: wrap it in $…$ so it renders" });
          }
          if (question.options && typeof question.explanation === "string" && namesOptionLetter(question.explanation)) {
            issues.push({ severity: "error", scope: question.id, message: "Explanation names an option by its letter, but options are mixed on screen: name the answer in words" });
          }
          if (question.options) {
            // Exact text: capitals can be the whole point (word stress "eDUcation", genotypes "Tt", "John" vs "john").
            const seen = new Set(question.options.map((o) => o.text.trim().replace(/\s+/g, " ")));
            if (seen.size !== question.options.length) {
              issues.push({ severity: "error", scope: question.id, message: "Duplicate option text: two options read the same" });
            }
          }

          // A note filed under the wrong letter tells a student something untrue about the option they chose. A bank may
          // note every option, the right one too; a note on the right one while another has none is one out of place.
          const rightIds = new Set([question.correctOptionId, ...(question.correctOptionIds ?? [])]);
          const optionIds = new Set((question.options ?? []).map((o) => o.id));
          const noted = Object.keys(question.distractorRationale ?? {});
          const everyOption = noted.length === optionIds.size;
          for (const id of noted) {
            if (!optionIds.has(id) || (rightIds.has(id) && !everyOption)) {
              issues.push({ severity: "error", scope: question.id, message: `Wrong-option note filed under "${id}", which is ${rightIds.has(id) ? "the right answer" : "not an option"}` });
            }
          }

          for (const objectiveId of question.objectiveIds) {
            if (!objectiveIds.has(objectiveId)) {
              issues.push({ severity: "error", scope: question.id, message: `Question references unknown objective: ${objectiveId}` });
            }
          }

          if (question.passageId && !index.passageById.has(question.passageId)) {
            issues.push({ severity: "error", scope: question.id, message: `Question references unknown passage: ${question.passageId}` });
          }

          // Questions on different passages may share a stem ("Choose the option that best fills gap 3.").
          const normalisedStem = `${question.passageId ?? ""}|${question.stem.trim().toLowerCase().replace(/\s+/g, " ")}`;
          if (stems.has(normalisedStem)) {
            issues.push({ severity: "error", scope: question.id, message: "Duplicate question stem within subtopic" });
          }
          stems.add(normalisedStem);
        }
        seenStems.set(subtopic.id, stems);
      }
    }
  }

  for (const [subtopicId] of index.lessonBySubtopicId) {
    if (!index.subtopicById.has(subtopicId)) {
      issues.push({ severity: "error", scope: subtopicId, message: "Lesson references a subtopic that does not exist in any subject.json" });
    }
  }

  for (const [subtopicId] of index.questionsBySubtopicId) {
    if (!index.subtopicById.has(subtopicId)) {
      issues.push({ severity: "error", scope: subtopicId, message: "Question file references a subtopic that does not exist in any subject.json" });
    }
  }

  for (const issue of [...validateUtme(index), ...validateSsce(index), ...validateIgcse(index), ...validateGradingScales()]) {
    issues.push({ severity: "error", scope: issue.scope, message: issue.message });
  }

  for (const issue of [
    ...validateRevisionCards(index),
    ...validatePreparedSkills(index),
    ...validateMisconceptions(index),
    ...validateWorkedExamples(index),
    ...validateLabs(index),
    ...validateConstructions(index),
    ...validateChallenges(index),
  ]) {
    issues.push({ severity: "error", scope: issue.scope, message: issue.message });
  }

  issues.push(...validatePrerequisites(index));
  issues.push(...validateTeachBack(index.lessonBySubtopicId.values()));

  if (options.enforceTiers) {
    for (const requirement of TIER_REQUIREMENTS) {
      const subject = index.subjectById.get(requirement.subjectId);
      if (!subject) {
        issues.push({ severity: "error", scope: requirement.subjectId, message: `Required Tier ${requirement.tier} subject is missing` });
        continue;
      }

      const stats = getSubjectStatsFromIndex(index, subject.id);
      const scope = requirement.subjectId;

      if (stats.topicCount < requirement.minTopics) {
        issues.push({ severity: "error", scope, message: `Needs ${requirement.minTopics} topics, has ${stats.topicCount}` });
      }
      if (stats.subtopicCount < requirement.minSubtopics) {
        issues.push({ severity: "error", scope, message: `Needs ${requirement.minSubtopics} subtopics, has ${stats.subtopicCount}` });
      }

      const requiredLessons = requirement.lessonRule === "per-subtopic" ? stats.subtopicCount : stats.topicCount;
      if (stats.lessonCount < requiredLessons) {
        issues.push({
          severity: "error",
          scope,
          message: `Needs ${requiredLessons} lessons (${requirement.lessonRule}), has ${stats.lessonCount}`,
        });
      }

      for (const topic of subject.topics) {
        for (const subtopic of topic.subtopics) {
          const count = (index.questionsBySubtopicId.get(subtopic.id) ?? []).length;
          if (count < requirement.minQuestionsPerSubtopic) {
            issues.push({
              severity: "error",
              scope: subtopic.id,
              message: `Needs ${requirement.minQuestionsPerSubtopic} questions, has ${count}`,
            });
          }
        }
      }
    }
  }

  return {
    issues,
    errorCount: issues.filter((i) => i.severity === "error").length,
    warningCount: issues.filter((i) => i.severity === "warning").length,
    index,
  };
}

function assertUnique(id: string, kind: string, issues: ValidationIssue[], seen: Set<string>): void {
  if (seen.has(id)) {
    issues.push({ severity: "error", scope: id, message: `Duplicate ${kind} id` });
  }
  seen.add(id);

  const pattern = ID_PATTERNS[kind as keyof typeof ID_PATTERNS];
  if (pattern && !pattern.test(id)) {
    issues.push({ severity: "error", scope: id, message: `Malformed ${kind} id` });
  }
}

export function getSubjectStatsFromIndex(index: ContentIndex, subjectId: string) {
  const subject = index.subjectById.get(subjectId);
  if (!subject) return { topicCount: 0, subtopicCount: 0, lessonCount: 0, questionCount: 0 };
  const subtopics = subject.topics.flatMap((t) => t.subtopics);
  return {
    topicCount: subject.topics.length,
    subtopicCount: subtopics.length,
    lessonCount: subtopics.filter((s) => index.lessonBySubtopicId.has(s.id)).length,
    questionCount: subtopics.reduce((sum, s) => sum + (index.questionsBySubtopicId.get(s.id) ?? []).length, 0),
  };
}

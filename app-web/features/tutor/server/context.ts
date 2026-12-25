import "server-only";
import { getLesson, getMisconception, getQuestionById, getSubtopic, getTopic } from "@/lib/content/loader";
import type { Question } from "@/lib/content/schema";
import { gradeAnswer, type SubmittedAnswer } from "@/lib/domain/assessment/grading";
import type { TutorContext, TutorQuestionContext } from "@/lib/domain/tutor/fallback";
import { buildGroundingText } from "@/lib/domain/tutor/grounding";
import { memoryPrompt } from "@/lib/domain/learning-memory/prompt";
import { readLearningMemory } from "@/lib/server/learning-memory/service";
import { currentSessionId, readProfileOrDefault } from "@/lib/server/profile/store";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { resolveCloudModel } from "@/lib/server/ai/cloud-models";
import { dialogueSkill, toTutorSkill } from "@/lib/domain/skills/dialogue";
import { resolveSelection } from "@/lib/domain/skills/selection";
import { isSharedReplyTurn } from "@/lib/domain/tutor/shared-reply";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import type { TutorRequest } from "./request";

/** Resolves a validated request into everything the model may see. Ids are looked up here, never trusted. */
export async function buildTutorContext(request: TutorRequest): Promise<TutorContext> {
  const profile = await readProfileOrDefault();
  const question = request.questionId ? getQuestionById(request.questionId) : null;
  const subtopicId = question?.subtopicId ?? request.subtopicId;
  const entry = subtopicId ? getSubtopic(subtopicId) : null;
  const topicEntry = !entry && request.topicId ? getTopic(request.topicId) : null;
  const lesson = subtopicId ? getLesson(subtopicId) : null;
  const studentCloudKey = (await getTutorKey()) ?? undefined;
  const studentCloudModel = studentCloudKey ? await resolveCloudModel(studentCloudKey) : undefined;

  const groundingText = lesson ? buildGroundingText(lesson.blocks) || undefined : undefined;
  const skill = dialogueSkill(request.skill);
  const selection = lesson && request.selection ? resolveSelection(lesson.blocks, request.selection) : null;
  // A fixed chip on a first turn gets one reply for everyone, so nothing about this student goes in its prompt.
  const sharedReply = isSharedReplyTurn(request, profile.educationLevel, curriculumOf(profile));
  // Built by code from the student's own work, after removed facts are dropped; capped at about 120 words.
  const memory = sharedReply ? "" : memoryPrompt(await readLearningMemory(profile, await currentSessionId()));

  // Only a misconception this student has a visible status for: the id alone is not trusted.
  const stored = request.misconceptionId ? readMisconceptionMap(profile.misconceptions)[request.misconceptionId] : undefined;
  const found = stored && stored.status !== "noticed" ? getMisconception(request.misconceptionId!) : null;
  const misconception = found ? { name: found.name, description: found.description, studentWording: found.studentWording } : undefined;

  return {
    ageBand: profile.ageBand,
    educationLevel: profile.educationLevel,
    curriculum: curriculumOf(profile),
    subjectName: entry?.subject.name ?? topicEntry?.subject.name ?? request.subjectName ?? "your subject",
    topicName: entry?.topic.name ?? topicEntry?.topic.name,
    subtopicName: entry?.subtopic.name,
    objectives: entry?.subtopic.objectives.map((o) => o.text) ?? topicEntry?.topic.subtopics.map((s) => s.name) ?? [],
    groundingText,
    alternateExplanation: request.alternateExplanation ?? false,
    userMessage: request.userMessage || undefined,
    surface: request.surface,
    // A dialogue skill runs on its own tutor mode, whatever the mode switch says.
    mode: skill?.dialogue.mode ?? request.mode,
    skill: skill ? toTutorSkill(skill, curriculumOf(profile)) : undefined,
    skillTurn: skill ? request.skillTurn : undefined,
    selection: selection ? { quote: selection.quote, passage: selection.passage, grounded: selection.grounded } : undefined,
    history: request.history,
    subtopicId: entry?.subtopic.id,
    memory: memory || undefined,
    misconception,
    sharedReply: sharedReply || undefined,
    question: question ? questionContext(question, request.studentAnswer ?? {}) : undefined,
    studentCloudKey,
    studentCloudModel,
  };
}

function questionContext(question: Question, answer: SubmittedAnswer): TutorQuestionContext {
  const grade = gradeAnswer(question, answer);
  return {
    stem: question.stem,
    studentAnswerLabel: answerLabel(question, answer),
    wasCorrect: grade.requiresManualReview ? null : grade.correct,
    correctAnswerLabel: grade.correctAnswerLabel,
    explanation: grade.explanation,
    distractorNote: grade.distractorNote,
  };
}

function answerLabel(question: Question, answer: SubmittedAnswer): string {
  const optionIds = answer.optionIds ?? (answer.optionId ? [answer.optionId] : []);
  if (optionIds.length > 0) {
    return optionIds.map((id) => question.options?.find((o) => o.id === id)?.text ?? id).join(", ");
  }
  return answer.value !== undefined ? String(answer.value) : "";
}

import type { Curriculum } from "@/lib/domain/student/curriculum";
import type { TutorSkill } from "@/lib/domain/skills/dialogue";

export type TutorSurface = "general" | "lesson" | "practice" | "quiz-review";

/** explain: answer directly. hint: one nudge, no final answer. check-my-thinking: judge the student's own reasoning. */
export type TutorMode = "explain" | "hint" | "check-my-thinking";

export interface TutorTurn {
  role: "student" | "tutor";
  text: string;
}

/** A question the student has already attempted. Answer-key fields are filled in by the server only. */
export interface TutorQuestionContext {
  stem: string;
  studentAnswerLabel: string;
  /** Null when the question cannot be auto-graded. */
  wasCorrect: boolean | null;
  correctAnswerLabel: string;
  explanation: string;
  /** Rationale for the specific wrong option the student picked, when the author wrote one. */
  distractorNote?: string;
}

/** A passage the student highlighted in a lesson. */
export interface TutorSelection {
  /** What the student selected, as copied from the page: untrusted, fenced as data in the prompt. */
  quote: string;
  /** The lesson's own text for the blocks the selection touched, read on the server. */
  passage: string;
  /** Whether the quote was found in that text. */
  grounded: boolean;
}

export interface TutorContext {
  ageBand: string;
  educationLevel: string;
  /** "igcse" words the exam and the examples for a Cambridge student; absent means the Nigerian curriculum. */
  curriculum?: Curriculum;
  subjectName: string;
  topicName?: string;
  subtopicName?: string;
  objectives: string[];
  /** Reviewed lesson text the reply must stay grounded in. */
  groundingText?: string;
  alternateExplanation: boolean;
  userMessage?: string;
  surface?: TutorSurface;
  mode?: TutorMode;
  history?: TutorTurn[];
  question?: TutorQuestionContext;
  /** A dialogue skill layered on the tutor (Socrates, analogy, …), resolved on the server from its id. */
  skill?: TutorSkill;
  /** Tutor replies so far in the skill, so the offline Socrates plan asks the right question next. */
  skillTurn?: number;
  selection?: TutorSelection;
  /** The subtopic the turn is about, resolved on the server; recorded with the turn in the evidence log. */
  subtopicId?: string;
  /** The learning-memory summary (`memoryPrompt`), built by code from the student's own work. Empty or absent: none. */
  memory?: string;
  /**
   * The fix-it pathway (plan 3.2): a misconception the student has been confirmed to make, looked up on the server
   * from the catalogue. Swapped into the prompt by code so the tutor addresses that mistake directly.
   */
  misconception?: TutorMisconception;
  /**
   * Server-only: the prompt holds nothing about this student (a fixed chip on a first turn, memory left out), so one
   * reply may be cached and shared with everyone who asks the same (`isSharedReplyTurn`).
   */
  sharedReply?: boolean;
  /** Server-only: the student's own online-model key. Never put in a prompt or a response. */
  studentCloudKey?: string;
  /** Server-only: the model chosen for that key from what the provider says it can use. */
  studentCloudModel?: string;
}

/** A misconception as the tutor prompt sees it: catalogue words only, nothing the student wrote. */
export interface TutorMisconception {
  name: string;
  /** What the student does, written for teachers. */
  description: string;
  /** The same, as the student was told it. */
  studentWording: string;
}

export const PROMPT_VERSION = "tutor-v3.4.0";

/**
 * Deterministic replies used whenever no AI provider is configured or a call
 * fails. Subject-agnostic so every subject has a working tutor on day one.
 */
export function getDeterministicTutorResponse(context: TutorContext): { response: string; strategy: string } {
  const subject = context.subjectName;
  const focus = context.subtopicName ?? context.topicName ?? subject;

  if (context.alternateExplanation) {
    return {
      strategy: "alternate-representation",
      response: context.objectives.length
        ? `Let's approach ${focus} differently. Try this: ${context.objectives[0]}. Work through that one goal in your own words first, then check it against the worked example in the lesson.`
        : `Let's approach ${focus} from another angle. Explain it back to me in your own words, one sentence at a time, and I'll tell you where the reasoning breaks.`,
    };
  }

  if (context.question && context.question.wasCorrect !== true) {
    return {
      strategy: "socratic",
      response: `Let's look at that question again. Re-read what it asks and tell me which idea from ${focus} it is testing. Then check your choice against the lesson, one step at a time.`,
    };
  }

  if (context.misconception && !context.question) {
    return {
      strategy: "misconception",
      response: `${context.misconception.studentWording} Try one small example both ways: the way you have been doing it, and the way the lesson shows. Which answer checks out? Tell me what you notice and I'll take it from there.`,
    };
  }

  if (context.userMessage) {
    return {
      strategy: "socratic",
      response: `Good question about ${focus}. Before I answer, tell me which part you are sure about and which part loses you. Naming the exact step usually reveals the gap — and it is the step I want us to work on.`,
    };
  }

  if (context.objectives.length > 0) {
    return {
      strategy: "socratic",
      response: `We are working towards this: ${context.objectives[0]}. In your own words, what is the first thing you would do to get there?`,
    };
  }

  return {
    strategy: "socratic",
    response: `Let's start with ${focus}. What do you already know about it, and where does your understanding stop?`,
  };
}

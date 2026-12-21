import "server-only";
import { getSubtopic } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";
import type { PublicQuestion } from "@/lib/content/schema";
import { welcomeBack, type WelcomeBack } from "@/lib/domain/learning-memory/welcome";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentSessionId } from "@/lib/server/profile/store";
import { readLearningMemory, welcomeQuestion } from "./service";

export interface WelcomeCard {
  welcome: WelcomeBack;
  question: PublicQuestion | null;
  lessonHref: string | null;
  accent?: string;
}

/** Everything the Home welcome-back card needs, or null when the student has not been away long enough. */
export async function welcomeCardFor(profile: StudentProfile, today = localDate()): Promise<WelcomeCard | null> {
  const memory = await readLearningMemory(profile, await currentSessionId(), today);
  const welcome = welcomeBack(memory, today);
  if (!welcome) return null;
  const found = getSubtopic(welcome.subtopicId);
  return {
    welcome,
    question: welcomeQuestion(profile, welcome.subtopicId, today),
    lessonHref: found ? learnHref(found.subject, found.topic, found.subtopic) : null,
    accent: found?.subject.accentColor,
  };
}

import "server-only";
import { challengeHref, getChallengesForLevel } from "@/lib/content/challenges";
import { inCurriculum } from "@/lib/content/curriculum-fit";
import { getSubject, idSlug } from "@/lib/content/loader";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { challengesUnder, challengeToOffer, withOffered } from "@/lib/domain/challenges/links";
import { challengeStateOf } from "@/lib/domain/challenges/state";
import { classesFor, type StudentProfile } from "@/lib/domain/student/types";
import { isLiveTopic } from "@/lib/server/arena-live/cards";
import { updateProfile } from "@/lib/server/profile/store";

export interface PracticeOffer {
  kind: "challenge" | "arena";
  title: string;
  line: string;
  href: string;
}

/**
 * One thing to do with a topic that is going well: a real-world challenge the first time the topic is mastered,
 * otherwise a live game on it.
 */
export async function afterGoodPractice(profile: StudentProfile, topicId: string): Promise<PracticeOffer | null> {
  const subject = getSubject(topicId.split(".").slice(0, 2).join("."));
  const topic = subject && subject.level === profile.educationLevel ? buildSubjectOverview(subject, profile).topics.find((t) => t.id === topicId) : undefined;
  if (!subject || !topic) return null;

  if (topic.status === "cleared" || topic.masteryState === "mastered") {
    const all = inCurriculum(getChallengesForLevel(profile.educationLevel === "undergraduate" ? "ug" : "sec"), profile);
    const challenge = challengeToOffer(challengesUnder(all, topicId, profile.classLevel, classesFor(profile.educationLevel)), topicId, challengeStateOf(profile));
    if (challenge) {
      await updateProfile((p) => ({ ...p, challenges: withOffered(challengeStateOf(p), topicId) }));
      return { kind: "challenge", title: `Use it on something real: ${challenge.title}`, line: `You have mastered ${topic.name}. This challenge puts it to work, in about ${challenge.minutes} minutes.`, href: challengeHref(challenge) };
    }
  }
  if (!isLiveTopic(profile, subject.id, topicId)) return null;
  return { kind: "arena", title: "Take this topic into the Arena", line: `A live game on ${topic.name}, with friends or against the computers.`, href: `/arena?subject=${idSlug(subject.id)}&topic=${idSlug(topicId)}` };
}

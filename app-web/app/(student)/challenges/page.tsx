import type { Metadata } from "next";
import { challengeHref, challengeSubjectIds, getChallengesForLevel } from "@/lib/content/challenges";
import { getSubject } from "@/lib/content/loader";
import { bestByChallenge, challengeStateOf, currentStageIndex } from "@/lib/domain/challenges/state";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { ChallengeList, type ChallengeCardData } from "@/features/challenges/components/challenge-list";

export const metadata: Metadata = { title: "Challenges" };

/** Real-world challenges for the student's level, the ones in their own courses first. */
export default async function ChallengesPage() {
  const profile = await readProfileOrDefault();
  const level = profile.educationLevel === "undergraduate" ? "ug" : "sec";
  const state = challengeStateOf(profile);
  const best = bestByChallenge(state);
  const enrolled = new Set(profile.selectedSubjectIds);

  const cards: ChallengeCardData[] = getChallengesForLevel(level).map((challenge) => {
    const subjects = challengeSubjectIds(challenge).flatMap((id) => {
      const subject = getSubject(id);
      return subject ? [{ id, name: subject.name, accent: subject.accentColor }] : [];
    });
    const active = state.active[challenge.id];
    const done = best.get(challenge.id);
    return {
      id: challenge.id,
      href: challengeHref(challenge),
      title: challenge.title,
      summary: challenge.summary,
      minutes: challenge.minutes,
      classLevel: challenge.classLevel,
      stageCount: challenge.stages.length,
      subjects,
      inProgress: active ? currentStageIndex(challenge, active) : null,
      best: done ? { percent: done.percent } : null,
      yourCourse: level === "ug" && subjects.some((s) => enrolled.has(s.id)),
    };
  });
  cards.sort((a, b) => Number(b.yourCourse) - Number(a.yourCourse));

  return <ChallengeList level={level} cards={cards} />;
}

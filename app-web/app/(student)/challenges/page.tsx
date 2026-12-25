import type { Metadata } from "next";
import { challengeHref, challengeSubjectIds, getChallengesForLevel } from "@/lib/content/challenges";
import { notFound } from "next/navigation";
import { inCurriculum } from "@/lib/content/curriculum-fit";
import { getSubject } from "@/lib/content/loader";
import { bestByChallenge, challengeStateOf, currentStageIndex } from "@/lib/domain/challenges/state";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { SECONDARY_CLASS_LEVELS, UNDERGRADUATE_CLASS_LEVELS } from "@/lib/domain/student/types";
import { ChallengeList, type ChallengeCardData } from "@/features/challenges/components/challenge-list";

export const metadata: Metadata = { title: "Challenges" };

/** Real-world challenges for the student's level, the ones in their own courses first. */
export default async function ChallengesPage() {
  const profile = await readProfileOrDefault();
  const level = profile.educationLevel === "undergraduate" ? "ug" : "sec";
  const state = challengeStateOf(profile);
  const best = bestByChallenge(state);
  const enrolled = new Set(profile.selectedSubjectIds);

  // The school challenges are set in Nigeria, for the Nigerian classes. With none for this student there is no page.
  const suited = inCurriculum(getChallengesForLevel(level), profile);
  if (level === "sec" && suited.length === 0) notFound();

  const cards: ChallengeCardData[] = suited.map((challenge) => {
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
  // Their own courses first, then the youngest class first, then the shorter challenge.
  const classOrder = (c: string) => [...SECONDARY_CLASS_LEVELS, ...UNDERGRADUATE_CLASS_LEVELS].indexOf(c as never);
  cards.sort((a, b) => Number(b.yourCourse) - Number(a.yourCourse) || classOrder(a.classLevel) - classOrder(b.classLevel) || a.minutes - b.minutes);

  return <ChallengeList level={level} cards={cards} />;
}

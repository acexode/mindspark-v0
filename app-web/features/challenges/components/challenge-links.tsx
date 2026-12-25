import Link from "next/link";
import type { Route } from "next";
import { challengeHref, getChallengesForLevel } from "@/lib/content/challenges";
import { inCurriculum } from "@/lib/content/curriculum-fit";
import { challengesUnder } from "@/lib/domain/challenges/links";
import { bestByChallenge, challengeStateOf } from "@/lib/domain/challenges/state";
import { classesFor, type StudentProfile } from "@/lib/domain/student/types";

const SHOWN = 3;

/** On a subject or topic page: the real-world challenges that use it, in one line. Nothing when there are none. */
export function ChallengeLinks({ id, name, profile }: { id: string; name: string; profile: StudentProfile }) {
  const under = challengesUnder(inCurriculum(getChallengesForLevel(profile.educationLevel === "undergraduate" ? "ug" : "sec"), profile), id, profile.classLevel, classesFor(profile.educationLevel)).slice(0, SHOWN);
  if (under.length === 0) return null;
  const best = bestByChallenge(challengeStateOf(profile));
  return (
    <p className="chl-links">
      <span>Real problems that use {name}</span>
      {under.map((c) => {
        const done = best.get(c.id);
        return (
          <Link key={c.id} href={challengeHref(c) as Route}>
            {c.title} <small>{done ? `best ${done.percent}%` : `${c.minutes} min`}</small>
          </Link>
        );
      })}
    </p>
  );
}

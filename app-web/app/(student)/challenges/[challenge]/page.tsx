import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { challengeSubjectIds, resolveChallenge } from "@/lib/content/challenges";
import { inCurriculum } from "@/lib/content/curriculum-fit";
import { getSubject } from "@/lib/content/loader";
import { toPublicChallenge } from "@/lib/domain/challenges/public";
import { bestByChallenge, challengeStateOf } from "@/lib/domain/challenges/state";
import { resumeChallenge } from "@/lib/server/challenges/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { ChallengeRunner } from "@/features/challenges/components/challenge-runner";
import { readableClass } from "@/features/challenges/components/challenge-list";
import { ScenarioPanel } from "@/features/challenges/components/scenario-panel";

type Params = Promise<{ challenge: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { challenge } = await params;
  return { title: resolveChallenge(challenge)?.title ?? "Challenge" };
}

/** One real-world challenge: the brief beside the stages, picked up where the student left off. */
export default async function ChallengePage({ params }: { params: Params }) {
  const { challenge: slug } = await params;
  const challenge = resolveChallenge(slug);
  if (!challenge) notFound();

  const profile = await readProfileOrDefault();
  if (inCurriculum([challenge], profile).length === 0) notFound();
  const state = challengeStateOf(profile);
  const best = bestByChallenge(state).get(challenge.id) ?? null;
  const subjects = challengeSubjectIds(challenge).flatMap((id) => getSubject(id) ?? []);
  const pub = toPublicChallenge(challenge);

  return (
    <div className="page chl-page" style={{ ["--accent" as string]: subjects[0]?.accentColor }}>
      <header className="chl-head">
        <div className="chl-head__text">
          <p className="chl-head__eyebrow">
            <span>Challenge</span>
            <span aria-hidden>·</span>
            <span>{subjects.map((s) => s.name).join(" and ")}</span>
            <span aria-hidden>·</span>
            <span>About {challenge.minutes} minutes</span>
            <span aria-hidden>·</span>
            <span>Suits {readableClass(challenge.classLevel)}</span>
          </p>
          <h1>{challenge.title}</h1>
          <p className="chl-head__summary">{challenge.summary}</p>
          {best && (
            <p className="chl-head__best">
              Your best so far: <strong className="num">{best.percent}%</strong>
            </p>
          )}
        </div>
        <Link className="btn btn--ghost" href="/challenges">
          <ArrowLeft size={18} aria-hidden /> All challenges
        </Link>
      </header>

      <ChallengeRunner challenge={pub} resume={resumeChallenge(challenge, state.active[challenge.id])} brief={<ScenarioPanel scenario={pub.scenario} />} />
    </div>
  );
}

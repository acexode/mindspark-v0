"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Play } from "@phosphor-icons/react";
import type { PublicChallenge } from "@/lib/domain/challenges/public";
import type { ChallengeResume, ExplanationView, StageView } from "@/lib/server/challenges/view";
import { beginChallenge, finishChallengeRun, type ChallengeFinish } from "../server/challenge-actions";
import { ChallengeSummary } from "./challenge-summary";
import { ExplainBox } from "./explain-box";
import { StageCard } from "./stage-card";

interface Props {
  challenge: PublicChallenge;
  resume: ChallengeResume | null;
  /** The scenario, rendered on the server: beside the stages on a wide screen, above them on a phone. */
  brief: ReactNode;
}

/** The challenge, stage by stage down a rail, with the brief alongside; then the explanation and the summary. */
export function ChallengeRunner({ challenge, resume, brief }: Props) {
  const [started, setStarted] = useState(Boolean(resume));
  const [views, setViews] = useState<Record<string, StageView>>(resume?.stages ?? {});
  const [explanation] = useState<ExplanationView | null>(resume?.explanation ?? null);
  const [finish, setFinish] = useState<ChallengeFinish | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const settled = (id: string) => Boolean(views[id]?.record.settled);
  const current = challenge.stages.findIndex((s) => !settled(s.id));
  const allDone = started && current === -1;
  const doneCount = challenge.stages.filter((s) => settled(s.id)).length;

  const begin = (restart: boolean) =>
    start(async () => {
      const result = await beginChallenge(challenge.id, restart);
      if (!result.ok) return setError(result.message);
      setError(null);
      if (restart) window.location.reload();
      else setStarted(true);
    });

  const finishRun = () =>
    start(async () => {
      const result = await finishChallengeRun(challenge.id);
      if (!result.ok) return setError(result.message);
      setError(null);
      setFinish(result.finish);
      requestAnimationFrame(() => document.getElementById("chl-summary-title")?.focus());
    });

  return (
    <div className="chl-layout">
      <aside className="chl-aside" aria-label="The brief">
        <details className="chl-aside__sheet" open>
          <summary>The brief</summary>
          {brief}
        </details>
      </aside>

      <div className="chl-main">
        <div className="chl-progress" role="group" aria-label={`${doneCount} of ${challenge.stages.length} stages done`}>
          <span className="chl-progress__label num">{finish ? "Finished" : started ? (allDone ? "All stages done" : `Stage ${current + 1} of ${challenge.stages.length}`) : `${challenge.stages.length} stages`}</span>
          <span className="chl-progress__bar" aria-hidden>
            {challenge.stages.map((s, i) => (
              <span key={s.id} data-state={settled(s.id) ? (views[s.id]?.record.ok ? "ok" : "done") : started && i === current ? "current" : undefined} />
            ))}
          </span>
        </div>

        {!started && (
          <div className="chl-start">
            <p>
              Read the brief, then work through the stages in order. Every answer is checked as you go, and each stage
              shows its worked solution once it is done.
            </p>
            <button type="button" className="btn btn--primary btn--lg" onClick={() => begin(false)} disabled={pending}>
              <Play size={18} weight="fill" aria-hidden /> {pending ? "Starting…" : "Start the challenge"}
            </button>
          </div>
        )}

        <div className="chl-rail">
          {challenge.stages.map((stage, i) => (
            <StageCard
              key={stage.id}
              challengeId={challenge.id}
              stage={stage}
              index={i}
              view={views[stage.id] ?? null}
              state={!started || (i > current && current !== -1) ? "locked" : settled(stage.id) ? "done" : "current"}
              onSettled={(view) => setViews((v) => ({ ...v, [stage.id]: view }))}
            />
          ))}
        </div>

        {allDone && !finish && (
          <ExplainBox challengeId={challenge.id} prompt={challenge.explain.prompt} points={challenge.explain.points} initial={explanation} pending={pending} onFinish={finishRun} />
        )}
        {finish && <ChallengeSummary finish={finish} onAgain={() => begin(true)} />}
        {error && (
          <p className="banner banner--warning" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

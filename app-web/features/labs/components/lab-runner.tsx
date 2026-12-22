"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Flask } from "@phosphor-icons/react";
import type { PublicLab } from "@/lib/content/lab-schema";
import type { PredictionReveal } from "@/lib/domain/labs/types";
import type { LabResume } from "@/lib/server/labs/view";
import { beginLab, predictLab, type LabFinish } from "../server/lab-actions";
import { ConclusionPanel } from "./conclusion-panel";
import { LabSection, LabSteps } from "./lab-section";
import { LabSummary } from "./lab-summary";
import { MeasureStages, type StageProgress } from "./measure-stages";
import { ObserveStages } from "./observe-stages";
import { PredictionCard } from "./prediction-card";

interface Props {
  lab: PublicLab;
  resume: LabResume | null;
  brief: ReactNode;
  aiAvailable: boolean;
  subtopicNames: string[];
  practiceHref: string | null;
  backHref: string;
  backLabel: string;
}

/**
 * The assessed flow, one section after another: prediction, then the bench and what is made of it (readings and a
 * graph, or a notebook of tests and a name for the salt), then the conclusion.
 */
export function LabRunner({ lab, resume, brief, aiAvailable, subtopicNames, practiceHref, backHref, backLabel }: Props) {
  const [seed, setSeed] = useState<number | null>(resume?.seed ?? null);
  const [prediction, setPrediction] = useState<PredictionReveal | null>(resume?.prediction ?? null);
  const [progress, setProgress] = useState<StageProgress>({ complete: false, settled: false });
  const [finish, setFinish] = useState<LabFinish | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const observation = lab.kind === "observation";

  const begin = (restart: boolean) =>
    start(async () => {
      const result = await beginLab(lab.id, restart);
      if (!result.ok) return setError(result.message);
      if (restart) window.location.reload();
      else setSeed(result.seed);
    });

  const predict = (optionId: string) =>
    start(async () => {
      const result = await predictLab(lab.id, optionId);
      if (!result.ok) return setError(result.message);
      setPrediction(result.reveal);
    });

  if (seed === null) {
    return (
      <div className="lab-flow">
        <LabSection step={0} title="Before you start" state="current">
          {brief}
          <button type="button" className="btn btn--primary btn--lg" onClick={() => begin(false)} disabled={pending}>
            <Flask size={20} weight="fill" aria-hidden /> {pending ? "Setting up the bench…" : "Set up the bench"}
          </button>
        </LabSection>
        {error && <p className="banner banner--warning" role="alert">{error}</p>}
      </div>
    );
  }

  const { complete, settled } = progress;
  const steps = [
    { name: "Predict", done: Boolean(prediction) },
    { name: observation ? "Test" : "Measure", done: complete },
    { name: observation ? "Name it" : lab.graph ? "Graph" : "Calculate", done: settled },
    { name: "Conclude", done: Boolean(finish) },
  ];
  const stage = { seed, open: Boolean(prediction), resume, onProgress: setProgress, onError: setError };

  return (
    <div className="lab-flow" key={attempt}>
      <LabSteps steps={steps} />
      <details className="lab-sheet">
        <summary>Apparatus and method</summary>
        {brief}
      </details>

      <LabSection step={1} title="Predict" state={prediction ? "done" : "current"}>
        <PredictionCard prediction={lab.prediction} made={prediction} showOutcome={complete} observation={observation} pending={pending} onPredict={predict} />
      </LabSection>

      {lab.kind === "observation" ? <ObserveStages lab={lab} {...stage} /> : <MeasureStages lab={lab} {...stage} />}

      <LabSection step={4} title="Conclude" state={!settled ? "locked" : finish ? "done" : "current"} lockedNote={observation ? "Opens once you have named the salt." : "Opens once you have worked out every value."}>
        {finish ? (
          <LabSummary
            finish={finish}
            observation={observation}
            subtopicNames={subtopicNames}
            practiceHref={practiceHref}
            backHref={backHref}
            backLabel={backLabel}
            onAgain={() => {
              setAttempt((a) => a + 1);
              begin(true);
            }}
          />
        ) : (
          <ConclusionPanel labId={lab.id} questions={lab.conclusion} aiAvailable={aiAvailable} onFinished={setFinish} />
        )}
      </LabSection>
      {error && <p className="banner banner--warning" role="alert">{error}</p>}
    </div>
  );
}

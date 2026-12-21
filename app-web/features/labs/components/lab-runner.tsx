"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Flask } from "@phosphor-icons/react";
import type { PublicLab } from "@/lib/content/lab-schema";
import { MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/analysis";
import { ENGINE_SPECS } from "@/lib/domain/labs/engines";
import { pointsFrom } from "@/lib/domain/labs/fit";
import type { AnalysisCheck, PredictionReveal, ReadingsCheck } from "@/lib/domain/labs/types";
import type { LabResume } from "@/lib/server/labs/view";
import { EngineBench } from "../engines/engine-bench";
import { beginLab, checkLabAnalysis, checkLabReadings, predictLab, type LabFinish } from "../server/lab-actions";
import { useResultsTable } from "../use-results-table";
import { AnalysisPanel } from "./analysis-panel";
import { ConclusionPanel } from "./conclusion-panel";
import { LabPlot } from "./lab-plot";
import { LabSection, LabSteps } from "./lab-section";
import { LabSummary } from "./lab-summary";
import { PredictionCard } from "./prediction-card";
import { ResultsTable } from "./results-table";
import { TitreSpread } from "./titre-spread";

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

/** The assessed flow, one section after another: prediction, bench and table, graph and working, conclusion. */
export function LabRunner({ lab, resume, brief, aiAvailable, subtopicNames, practiceHref, backHref, backLabel }: Props) {
  const [seed, setSeed] = useState<number | null>(resume?.seed ?? null);
  const [prediction, setPrediction] = useState<PredictionReveal | null>(resume?.prediction ?? null);
  const [check, setCheck] = useState<ReadingsCheck | null>(resume?.readings ?? null);
  const [analysis, setAnalysis] = useState<Record<string, AnalysisCheck>>(resume?.analysis ?? {});
  const [pendingCalc, setPendingCalc] = useState<string | null>(null);
  const [finish, setFinish] = useState<LabFinish | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const table = useResultsTable(lab, resume?.rows ?? []);

  const derived = new Set(ENGINE_SPECS[lab.setup.engine].columns.filter((c) => c.kind === "derived").map((c) => c.id));
  const complete = Boolean(check?.complete) && !table.dirty;
  const settled = lab.analysis.every((a) => analysis[a.id] && (analysis[a.id].ok || analysis[a.id].tries >= MAX_ANALYSIS_TRIES));
  const fail = (message: string) => setError(message);

  const begin = (restart: boolean) =>
    start(async () => {
      const result = await beginLab(lab.id, restart);
      if (!result.ok) return fail(result.message);
      if (restart) window.location.reload();
      else setSeed(result.seed);
    });

  const predict = (optionId: string) =>
    start(async () => {
      const result = await predictLab(lab.id, optionId);
      if (!result.ok) return fail(result.message);
      setPrediction(result.reveal);
    });

  const checkTable = () =>
    start(async () => {
      const result = await checkLabReadings(lab.id, table.asRows());
      if (!result.ok) return fail(result.message);
      setError(null);
      setCheck(result.check);
      table.setDirty(false);
      if (!result.check.complete) setAnalysis({});
    });

  const checkValue = (id: string, value: number) => {
    setPendingCalc(id);
    void checkLabAnalysis(lab.id, id, value).then((result) => {
      setPendingCalc(null);
      if (!result.ok) return fail(result.message);
      setAnalysis((a) => ({ ...a, [id]: result.result }));
    });
  };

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

  const rows = table.asRows();
  const graph = lab.graph;
  const gradient = analysis.gradient;
  const steps = [
    { name: "Predict", done: Boolean(prediction) },
    { name: "Measure", done: complete },
    { name: graph ? "Graph" : "Calculate", done: settled && complete },
    { name: "Conclude", done: Boolean(finish) },
  ];

  return (
    <div className="lab-flow" key={attempt}>
      <LabSteps steps={steps} />
      <details className="lab-sheet">
        <summary>Apparatus and method</summary>
        {brief}
      </details>

      <LabSection step={1} title="Predict" state={prediction ? "done" : "current"}>
        <PredictionCard prediction={lab.prediction} made={prediction} showOutcome={complete} pending={pending} onPredict={predict} />
      </LabSection>

      <LabSection step={2} title="Measure" state={!prediction ? "locked" : complete ? "done" : "current"} lockedNote="Opens once you have made your prediction.">
        <EngineBench lab={lab} seed={seed} onRecord={table.record} />
        <ResultsTable
          columns={lab.table.columns}
          derived={derived}
          rowLabels={lab.table.rows.labels}
          maxRows={lab.table.rows.max}
          cells={table.cells}
          check={check}
          stale={table.dirty}
          pending={pending}
          onChange={table.setCell}
          onAddRow={table.addRow}
          onCheck={checkTable}
        />
      </LabSection>

      <LabSection step={3} title={graph ? "Plot and work out" : "Work it out"} state={!complete ? "locked" : settled ? "done" : "current"} lockedNote="Opens once every reading in your table checks out.">
        {graph ? (
          <LabPlot
            title={graph.title}
            xLabel={columnLabel(lab, graph.x)}
            yLabel={columnLabel(lab, graph.y)}
            points={pointsFrom(rows, graph.x, graph.y)}
            showFit={Boolean(gradient && (gradient.ok || gradient.tries >= MAX_ANALYSIS_TRIES))}
            studentGradient={gradient ? gradient.value : null}
          />
        ) : (
          <TitreSpread
            rough={rows[0]?.titre ?? null}
            runs={rows.slice(1).flatMap((r, i) => (typeof r.titre === "number" ? [{ label: lab.table.rows.labels?.[i + 1] ?? `${i + 1}`, titre: r.titre }] : []))}
          />
        )}
        <AnalysisPanel items={lab.analysis} results={analysis} pendingId={pendingCalc} onCheck={checkValue} />
      </LabSection>

      <LabSection step={4} title="Conclude" state={!complete || !settled ? "locked" : finish ? "done" : "current"} lockedNote="Opens once you have worked out every value.">
        {finish ? (
          <LabSummary
            finish={finish}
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

function columnLabel(lab: PublicLab, id: string): string {
  const col = lab.table.columns.find((c) => c.id === id);
  return col ? `${col.label}${col.unit ? ` / ${col.unit}` : ""}` : id;
}

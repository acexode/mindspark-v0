"use client";

import { useEffect, useState, useTransition } from "react";
import type { PublicMeasurementLab } from "@/lib/content/lab-schema";
import { MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/tries";
import { benchFor, specFor } from "@/lib/domain/labs/engines";
import { pointsFrom } from "@/lib/domain/labs/fit";
import { linePoints } from "@/lib/domain/labs/line-points";
import type { AnalysisCheck, ReadingsCheck } from "@/lib/domain/labs/types";
import type { LabResume } from "@/lib/server/labs/view";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { EngineBench } from "../engines/engine-bench";
import { checkLabAnalysis, checkLabReadings } from "../server/lab-actions";
import { useResultsTable } from "../use-results-table";
import { AnalysisPanel } from "./analysis-panel";
import { LabPlot } from "./lab-plot";
import { LabSection } from "./lab-section";
import { ResultsTable } from "./results-table";
import { TitreSpread } from "./titre-spread";

/** How far the middle of a practical has got: the record right, and every value or name settled. */
export interface StageProgress {
  complete: boolean;
  settled: boolean;
}

interface Props {
  lab: PublicMeasurementLab;
  seed: number;
  /** The prediction is made, so the bench is open. */
  open: boolean;
  resume: LabResume | null;
  onProgress: (progress: StageProgress) => void;
  onError: (message: string | null) => void;
}

/** A measurement experiment's two middle stages: readings in a table, then the graph and the values worked out from it. */
export function MeasureStages({ lab, seed, open, resume, onProgress, onError }: Props) {
  const [check, setCheck] = useState<ReadingsCheck | null>(resume?.readings ?? null);
  const [analysis, setAnalysis] = useState<Record<string, AnalysisCheck>>(resume?.analysis ?? {});
  const [pendingCalc, setPendingCalc] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const table = useResultsTable(lab, resume?.rows ?? []);

  const spec = specFor(lab.setup);
  const derived = new Set(spec.columns.filter((c) => c.kind === "derived").map((c) => c.id));
  const signed = new Set(spec.columns.filter((c) => c.signed).map((c) => c.id));
  const isSettled = (id: string) => Boolean(analysis[id] && (analysis[id].ok || analysis[id].tries >= MAX_ANALYSIS_TRIES));
  const complete = Boolean(check?.complete) && !table.dirty;
  const settled = lab.analysis.every((a) => isSettled(a.id));
  useEffect(() => onProgress({ complete, settled: complete && settled }), [complete, settled, onProgress]);

  const checkTable = () =>
    start(async () => {
      const result = await checkLabReadings(lab.id, table.asRows());
      if (!result.ok) return onError(result.message);
      onError(null);
      setCheck(result.check);
      table.setDirty(false);
      if (!result.check.complete) setAnalysis({});
    });

  const checkValue = (id: string, value: number) => {
    setPendingCalc(id);
    void checkLabAnalysis(lab.id, id, value).then((result) => {
      setPendingCalc(null);
      if (!result.ok) return onError(result.message);
      setAnalysis((a) => ({ ...a, [id]: result.result }));
    });
  };

  const rows = table.asRows();
  const graph = lab.graph;
  const gradient = analysis.gradient;
  const points = graph ? pointsFrom(rows, graph.x, graph.y) : [];
  const onLine = linePoints(benchFor(lab.setup, seed), points);
  // Where the straight part ends is a question of its own: the line shows it only once that is settled.
  const lineTo = isSettled("elasticLimit") ? Math.max(...onLine.map((p) => p.x)) : undefined;
  return (
    <>
      <LabSection step={2} title="Measure" state={!open ? "locked" : complete ? "done" : "current"} lockedNote="Opens once you have made your prediction.">
        <EngineBench lab={lab} seed={seed} onRecord={table.record} />
        <ResultsTable
          columns={lab.table.columns}
          derived={derived}
          signed={signed}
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
        {derived.size > 0 && (
          <div className="qc-aids">
            <CalculatorButton />
          </div>
        )}
      </LabSection>

      <LabSection step={3} title={graph ? "Plot and work out" : "Work it out"} state={!complete ? "locked" : settled ? "done" : "current"} lockedNote="Opens once every reading in your table checks out.">
        {graph ? (
          <LabPlot
            title={graph.title}
            xLabel={columnLabel(lab, graph.x)}
            yLabel={columnLabel(lab, graph.y)}
            points={points}
            onLine={onLine}
            lineTo={lineTo}
            curve={spec.curve}
            lineFrom={spec.lineFrom}
            freeY={spec.freeY}
            showFit={isSettled(spec.fitAfter ?? spec.result)}
            studentGradient={gradient ? gradient.value : null}
          />
        ) : (
          <TitreSpread
            rough={rows[0]?.titre ?? null}
            runs={rows.slice(1).flatMap((r, i) => (typeof r.titre === "number" ? [{ label: lab.table.rows.labels?.[i + 1] ?? `${i + 1}`, titre: r.titre }] : []))}
          />
        )}
        <div className="qc-aids">
          <CalculatorButton />
        </div>
        <AnalysisPanel items={lab.analysis} results={analysis} pendingId={pendingCalc} onCheck={checkValue} />
      </LabSection>
    </>
  );
}

function columnLabel(lab: PublicMeasurementLab, id: string): string {
  const col = lab.table.columns.find((c) => c.id === id);
  return col ? `${col.label}${col.unit ? ` / ${col.unit}` : ""}` : id;
}

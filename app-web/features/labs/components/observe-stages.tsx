"use client";

import { useEffect, useState, useTransition } from "react";
import type { PublicObservationLab } from "@/lib/content/lab-schema";
import { NAMING_PARTS, type NamingPart, type ReadingsCheck, type TestRecord } from "@/lib/domain/labs/types";
import { saltFor, type NamingCheck } from "@/lib/domain/labs/naming";
import { STEP_IDS } from "@/lib/domain/simulations/salt-analysis/reactions";
import type { LabResume } from "@/lib/server/labs/view";
import { SaltBench } from "../engines/salt/salt-bench";
import { checkLabNotebook, nameSalt } from "../server/notebook-actions";
import { LabSection } from "./lab-section";
import { NamingPanel, namingSettled } from "./naming-panel";
import { NotebookTable } from "./notebook-table";
import type { StageProgress } from "./measure-stages";

interface Props {
  lab: PublicObservationLab;
  seed: number;
  open: boolean;
  resume: LabResume | null;
  onProgress: (progress: StageProgress) => void;
  onError: (message: string | null) => void;
}

/** An observation practical's two middle stages: test and record, then name the salt. */
export function ObserveStages({ lab, seed, open, resume, onProgress, onError }: Props) {
  const salt = saltFor(lab.setup, seed);
  const [records, setRecords] = useState<TestRecord[]>(resume?.notebook ?? []);
  const [check, setCheck] = useState<ReadingsCheck | null>(resume?.readings ?? null);
  const [stale, setStale] = useState(false);
  const [naming, setNaming] = useState<Partial<Record<NamingPart, NamingCheck>>>(resume?.naming ?? {});
  const [pendingPart, setPendingPart] = useState<NamingPart | null>(null);
  const [pending, start] = useTransition();

  const complete = Boolean(check?.complete) && !stale;
  const settled = NAMING_PARTS.every((part) => namingSettled(naming[part]));
  useEffect(() => onProgress({ complete, settled: complete && settled }), [complete, settled, onProgress]);

  const write = (record: TestRecord) => {
    setRecords((rows) => {
      const others = rows.filter((r) => r.step !== record.step);
      return [...others, record].sort((a, b) => STEP_IDS.indexOf(a.step) - STEP_IDS.indexOf(b.step));
    });
    setStale(true);
  };

  const checkBook = () =>
    start(async () => {
      const result = await checkLabNotebook(lab.id, records);
      if (!result.ok) return onError(result.message);
      onError(null);
      setCheck(result.check);
      setStale(false);
      if (!result.check.complete) setNaming({});
    });

  const name = (part: NamingPart, value: string) => {
    setPendingPart(part);
    void nameSalt(lab.id, part, value).then((result) => {
      setPendingPart(null);
      if (!result.ok) return onError(result.message);
      onError(null);
      setNaming((n) => ({ ...n, [part]: result.result }));
    });
  };

  return (
    <>
      <LabSection step={2} title="Test and record" state={!open ? "locked" : complete ? "done" : "current"} lockedNote="Opens once you have made your prediction.">
        <SaltBench salt={salt} setup={lab.setup} notebook={records} onWrite={write} />
        <NotebookTable
          records={records}
          barium={lab.setup.barium}
          check={check}
          stale={stale}
          pending={pending}
          onRemove={(step) => {
            setRecords((rows) => rows.filter((r) => r.step !== step));
            setStale(true);
          }}
          onCheck={checkBook}
        />
      </LabSection>
      <LabSection step={3} title="Name the salt" state={!complete ? "locked" : settled ? "done" : "current"} lockedNote="Opens once your notebook leaves one positive and one negative ion.">
        <NamingPanel bottle={lab.setup.bottle} results={naming} pending={pendingPart} onCheck={name} />
      </LabSection>
    </>
  );
}

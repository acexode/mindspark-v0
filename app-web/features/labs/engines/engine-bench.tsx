"use client";

import type { PublicLab } from "@/lib/content/lab-schema";
import { benchFor } from "@/lib/domain/labs/engines";
import { CircuitBench } from "./circuit-bench";
import { PendulumBench } from "./pendulum-bench";
import { TitrationBench } from "./titration-bench";

interface Props {
  lab: PublicLab;
  seed: number;
  onRecord: (values: Record<string, number>, row?: number) => void;
}

/** The experiment's engine, set up for this attempt's seed. */
export function EngineBench({ lab, seed, onRecord }: Props) {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return <PendulumBench bench={bench.bench} length={bench.length} amplitudeDegrees={bench.amplitudeDegrees} seed={seed} onRecord={onRecord} />;
    case "dc-circuit":
      return <CircuitBench bench={bench.bench} rheostat={bench.rheostat} seed={seed} onRecord={onRecord} />;
    case "titration":
      return (
        <TitrationBench
          bench={bench.bench}
          seed={seed}
          runLabels={lab.table.rows.labels ?? ["Rough", "1st", "2nd", "3rd"]}
          acidName={bench.acid.name}
          baseName={bench.base.name}
          onRecord={onRecord}
        />
      );
  }
}

"use client";

import type { PublicMeasurementLab } from "@/lib/content/lab-schema";
import { benchFor } from "@/lib/domain/labs/engines";
import { CircuitBench } from "./circuit-bench";
import { CalorimetryBench } from "./calorimetry/calorimetry-bench";
import { BridgeBench } from "./metre-bridge/bridge-bench";
import { MomentsBench } from "./moments/moments-bench";
import { OpticsBench } from "./optics/optics-bench";
import { OsmosisBench } from "./osmosis/osmosis-bench";
import { PendulumBench } from "./pendulum-bench";
import { RateBench } from "./reaction-rate/rate-bench";
import { SpringBench } from "./spring/spring-bench";
import { TitrationBench } from "./titration-bench";

interface Props {
  lab: PublicMeasurementLab;
  seed: number;
  onRecord: (values: Record<string, number>, row?: number) => void;
}

/** The experiment's engine, set up for this attempt's seed. */
export function EngineBench({ lab, seed, onRecord }: Props) {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return <PendulumBench bench={bench.bench} length={bench.length} amplitudeDegrees={bench.amplitudeDegrees} bobs={bench.bobs} seed={seed} onRecord={onRecord} />;
    case "dc-circuit":
      return <CircuitBench bench={bench.bench} rheostat={bench.rheostat} seed={seed} onRecord={onRecord} />;
    case "spring":
      return <SpringBench bench={bench.bench} slot={bench.slot} slots={bench.slots} unload={bench.unload} seed={seed} onRecord={onRecord} />;
    case "metre-bridge":
      return <BridgeBench bench={bench.bench} jockey={bench.jockey} seed={seed} onRecord={onRecord} />;
    case "moments":
      return <MomentsBench bench={bench.bench} seed={seed} onRecord={onRecord} />;
    case "calorimetry":
      return <CalorimetryBench bench={bench.bench} seed={seed} onRecord={onRecord} />;
    case "reaction-rate":
      return <RateBench bench={bench.bench} acid={bench.acid} seed={seed} onRecord={onRecord} />;
    case "optics":
      return <OpticsBench bench={bench.bench} objectDistance={bench.objectDistance} screen={bench.screen} onRecord={onRecord} />;
    case "osmosis":
      return <OsmosisBench bench={bench.bench} tissue={bench.tissue} solute={bench.solute} seed={seed} onRecord={onRecord} />;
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

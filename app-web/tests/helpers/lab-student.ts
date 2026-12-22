import type { Lab } from "@/lib/content/lab-schema";
import { benchFor } from "@/lib/domain/labs/engines";
import type { LabRow } from "@/lib/domain/labs/types";
import { readMeters } from "@/lib/domain/simulations/dc-circuit/model";
import { stopwatchReading } from "@/lib/domain/simulations/pendulum/model";
import { roundTo } from "@/lib/domain/simulations/random";
import { buretteReading, initialReading, runEndpoint } from "@/lib/domain/simulations/titration/model";

/**
 * A careful student at the bench: takes readings the way the engine shows them for this seed and works out the
 * derived columns correctly. Used by the tests (and nothing else) to fill a results table that should pass.
 */
export function carefulRows(lab: Lab, seed: number): LabRow[] {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return [0.3, 0.45, 0.6, 0.75, 0.9, 1.05].map((length, run) => {
        const time = stopwatchReading(length, bench.bench, seed, run);
        const period = roundTo(time / bench.bench.oscillations, 3);
        return { length, time, period, periodSquared: roundTo(period * period, 3) };
      });
    case "dc-circuit":
      return [2, 5, 8, 12, 16, 20].map((setting) => {
        const { current, pd } = readMeters(bench.bench, setting, seed);
        return { current, pd };
      });
    case "titration":
      return [0, 1, 2, 3].map((run) => {
        const initial = initialReading(seed, run);
        const added = runEndpoint(bench.bench, seed, run) + (run === 0 ? 0.8 : 0.02);
        const final = buretteReading(initial, added);
        return { final, initial, titre: roundTo(final - initial, 2) };
      });
  }
}

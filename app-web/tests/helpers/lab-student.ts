import type { MeasurementLab } from "@/lib/content/lab-schema";
import { benchFor } from "@/lib/domain/labs/engines";
import type { LabRow } from "@/lib/domain/labs/types";
import { readMeters } from "@/lib/domain/simulations/dc-circuit/model";
import { imageDistance } from "@/lib/domain/simulations/optics/model";
import { finalMass, initialMass } from "@/lib/domain/simulations/osmosis/model";
import { stopwatchReading } from "@/lib/domain/simulations/pendulum/model";
import { roundTo, roundToStep } from "@/lib/domain/simulations/random";
import { load as springLoad, pointer, readingFrom } from "@/lib/domain/simulations/spring/model";
import { buretteReading, initialReading, runEndpoint } from "@/lib/domain/simulations/titration/model";

/**
 * A careful student at the bench: takes readings the way the engine shows them for this seed and works out the
 * derived columns correctly. Used by the tests (and nothing else) to fill a results table that should pass.
 */
export function carefulRows(lab: MeasurementLab, seed: number): LabRow[] {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      if (bench.bobs) {
        return bench.bobs.map((mass, run) => {
          const time = stopwatchReading(bench.length.start, bench.bench, seed, run);
          return { mass, time, period: roundTo(time / bench.bench.oscillations, 3) };
        });
      }
      return [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((share, run) => {
        const length = roundToStep(bench.length.min + share * (bench.length.max - bench.length.min), bench.length.step);
        const time = stopwatchReading(length, bench.bench, seed, run);
        const period = roundTo(time / bench.bench.oscillations, 3);
        return { length, time, period, periodSquared: roundTo(period * period, 3) };
      });
    case "dc-circuit":
      return [0, 0.12, 0.25, 0.45, 0.7, 1].map((share) => {
        const setting = roundToStep(bench.rheostat.min + share * (bench.rheostat.max - bench.rheostat.min), bench.rheostat.step);
        const { current, pd } = readMeters(bench.bench, setting, seed);
        return { current, pd };
      });
    case "spring": {
      const readings = Array.from({ length: bench.slots + 1 }, (_, i) => {
        const at = pointer(i * bench.slot, bench.bench, seed);
        return { mass: i * bench.slot, reading: readingFrom(at, at) };
      });
      return readings.map(({ mass, reading }) => ({ mass, load: roundTo(springLoad(mass, bench.bench), 2), reading, extension: roundTo(reading - readings[0].reading, 1) }));
    }
    case "optics":
      return [0, 0.15, 0.3, 0.5, 0.75, 1].map((share) => {
        const u = roundToStep(bench.objectDistance.min + share * (bench.objectDistance.max - bench.objectDistance.min), bench.objectDistance.step);
        const v = roundTo(imageDistance(u, bench.bench.focal)!, 1);
        return { u, v, inverseU: roundTo(1 / u, 4), inverseV: roundTo(1 / v, 4), magnification: roundTo(v / u, 2) };
      });
    case "osmosis":
      return bench.bench.concentrations.map((concentration, tube) => {
        const initial = initialMass(tube, seed);
        const final = finalMass(tube, bench.bench, seed, true);
        const change = roundTo(final - initial, 2);
        return { concentration, initial, final, change, percent: roundTo((100 * change) / initial, 1) };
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

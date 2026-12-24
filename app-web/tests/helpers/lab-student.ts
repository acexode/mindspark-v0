import type { MeasurementLab } from "@/lib/content/lab-schema";
import { benchFor } from "@/lib/domain/labs/engines";
import type { LabRow } from "@/lib/domain/labs/types";
import { readingTimes, thermometer } from "@/lib/domain/simulations/calorimetry/model";
import { readMeters } from "@/lib/domain/simulations/dc-circuit/model";
import { balancePoint } from "@/lib/domain/simulations/metre-bridge/model";
import { balanceMark, PIVOT_MARK } from "@/lib/domain/simulations/moments/model";
import { imageDistance } from "@/lib/domain/simulations/optics/model";
import { finalLength, finalMass, initialMass } from "@/lib/domain/simulations/osmosis/model";
import { stopwatchReading } from "@/lib/domain/simulations/pendulum/model";
import { crossGone, dilutedConcentration, rateOf } from "@/lib/domain/simulations/reaction-rate/model";
import { roundTo, roundToStep, seededNoise } from "@/lib/domain/simulations/random";
import { load as springLoad, pointer, pointerUnloading, readingFrom } from "@/lib/domain/simulations/spring/model";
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
      if (bench.unload) {
        const rows = readings.map(({ mass, reading }) => {
          const back = pointerUnloading(mass, bench.bench, seed);
          const unloading = readingFrom(back, back);
          return { mass, load: roundTo(springLoad(mass, bench.bench), 2), reading, unloading, mean: roundTo((reading + unloading) / 2, 2) };
        });
        return rows.map((row) => ({ ...row, extension: roundTo(row.mean - rows[0].mean, 2) }));
      }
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
        const row = { concentration, initial, final, change, percent: roundTo((100 * change) / initial, 1) };
        if (!bench.bench.stripLength) return row;
        const length = finalLength(tube, bench.bench, seed);
        return { ...row, length, stretch: roundTo(length - bench.bench.stripLength, 1) };
      });
    case "titration":
      return [0, 1, 2, 3].map((run) => {
        const initial = initialReading(seed, run);
        const added = runEndpoint(bench.bench, seed, run) + (run === 0 ? 0.8 : 0.02);
        const final = buretteReading(initial, added);
        return { final, initial, titre: roundTo(final - initial, 2) };
      });
    // Hand and eye: a student settles within a millimetre or two of the true point, not always on it.
    case "metre-bridge":
      return bench.bench.known.map((known) => {
        const balance = roundTo(balancePoint(known, bench.bench, seed) + seededNoise(seed, `hand:${known}`, 0.08), 1);
        const rest = roundTo(100 - balance, 1);
        return { known, balance, rest, ratio: roundTo(balance / rest, 3) };
      });
    case "moments":
      return bench.bench.masses.map((mass) => {
        const mark = roundTo(balanceMark(mass, bench.bench, seed) + seededNoise(seed, `hand:${mass}`, 0.1), 1);
        return { mass, mark, distance: roundTo(mark - PIVOT_MARK, 1), inverseMass: roundTo(1 / mass, 4) };
      });
    case "calorimetry":
      return readingTimes(bench.bench).map((time) => ({ time, temperature: thermometer(time, bench.bench, seed) }));
    case "reaction-rate":
      return bench.bench.volumes.map((volume) => {
        const concentration = dilutedConcentration(volume, bench.bench);
        // Reaction time, on a clock running three times faster than life.
        const time = roundTo(crossGone(concentration, bench.bench, seed) + 0.4 + seededNoise(seed, `hand:${volume}`, 0.5), 1);
        return { volume, water: bench.bench.total - volume, concentration: roundTo(concentration, 3), time, rate: roundTo(rateOf(time), 1) };
      });
  }
}

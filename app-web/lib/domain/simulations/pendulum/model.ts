import { roundTo, seededNoise } from "../random";

/**
 * The simple pendulum, for small swings: T = 2π √(l / g). The bench times a number of whole oscillations with a
 * stopwatch, and a person starting and stopping a stopwatch is never exact; that reaction error is the measurement
 * noise, seeded per run.
 */

export interface PendulumBench {
  /** Acceleration of free fall at the bench, m s⁻². */
  gravity: number;
  /** Whole oscillations timed per run (WAEC uses 20, sometimes 10 or 50). */
  oscillations: number;
  /** Standard deviation of the stopwatch error per run, in seconds (start and stop reactions together). */
  reactionSd: number;
}

/** Period of one oscillation in seconds, for a length in metres. */
export function period(lengthM: number, gravity: number): number {
  if (lengthM <= 0 || gravity <= 0) return 0;
  return 2 * Math.PI * Math.sqrt(lengthM / gravity);
}

/** The bob's angle at time t (seconds) after release from `amplitude` radians: small-angle motion. */
export function angleAt(t: number, lengthM: number, gravity: number, amplitude: number): number {
  const T = period(lengthM, gravity);
  return T === 0 ? 0 : amplitude * Math.cos((2 * Math.PI * t) / T);
}

/** The true time for the bench's oscillations, before anyone touches a stopwatch. */
export function trueTime(lengthM: number, bench: PendulumBench): number {
  return bench.oscillations * period(lengthM, bench.gravity);
}

/**
 * What the stopwatch shows after timing run `run` at this length: the true time plus the seeded reaction error,
 * to the hundredth of a second a digital stopwatch shows. Same seed, length and run: same reading.
 */
export function stopwatchReading(lengthM: number, bench: PendulumBench, seed: number, run: number): number {
  const noise = seededNoise(seed, `pendulum:${roundTo(lengthM, 3)}:${run}`, bench.reactionSd);
  return roundTo(Math.max(0, trueTime(lengthM, bench) + noise), 2);
}

/** The gradient of T² against l that the true relationship gives: 4π² / g, in s² m⁻¹. */
export function trueGradient(gravity: number): number {
  return (4 * Math.PI * Math.PI) / gravity;
}

/** g from one length and its period: 4π²l / T². */
export function gravityFromPeriod(lengthM: number, T: number): number | null {
  return T > 0 ? (4 * Math.PI * Math.PI * lengthM) / (T * T) : null;
}

/** g from a gradient of T² against l. */
export function gravityFromGradient(gradient: number): number | null {
  return gradient > 0 ? (4 * Math.PI * Math.PI) / gradient : null;
}

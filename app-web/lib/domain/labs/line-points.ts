import { coolingPoints } from "@/lib/domain/simulations/calorimetry/model";
import type { Bench } from "./engines";
import type { Point } from "./fit";

/**
 * The points the best straight line is drawn through. Most graphs use them all; a spring uses only those up to its
 * elastic limit, and a cooling line only those after the peak. The graph and the marking both ask here, so the line
 * a student sees is the line their gradient is checked against.
 */
export function linePoints(bench: Bench, points: readonly Point[]): Point[] {
  if (bench.engine === "calorimetry") return coolingPoints(points);
  const limit = bench.engine === "spring" ? bench.bench.limit : null;
  return points.filter((p) => limit === null || p.y <= limit);
}

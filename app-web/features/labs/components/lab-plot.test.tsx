import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { isObservation, type MeasurementLab } from "@/lib/content/lab-schema";
import { loadLabs } from "@/lib/content/labs-load";
import { analysisReferences } from "@/lib/domain/labs/analysis";
import { benchFor, specFor } from "@/lib/domain/labs/engines";
import { leastSquares, pointsFrom } from "@/lib/domain/labs/fit";
import { linePoints } from "@/lib/domain/labs/line-points";
import { carefulRows } from "@/tests/helpers/lab-student";
import { LabPlot } from "./lab-plot";

const labs = loadLabs(path.join(process.cwd(), "content")).labs.filter((l): l is MeasurementLab => !isObservation(l));
const elastic = labs.find((l) => l.id === "sec.physics.lab.elastic-limit")!;
const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 3);

/** Draws the graph as the page does, and reads a line's gradient back off the picture through its tick labels. */
function drawnGradient(lab: MeasurementLab, seed: number, className: string, studentGradient?: number) {
  const bench = benchFor(lab.setup, seed);
  const spec = specFor(lab.setup);
  const points = pointsFrom(carefulRows(lab, seed), lab.graph!.x, lab.graph!.y);
  const html = renderToStaticMarkup(
    <LabPlot title="" xLabel="x" yLabel="y" points={points} onLine={linePoints(bench, points)} lineFrom={spec.lineFrom} freeY={spec.freeY} showFit studentGradient={studentGradient} />,
  );
  const [x1, y1, x2, y2] = new RegExp(`<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" class="${className}"`).exec(html)!.slice(1).map(Number);
  const ticks = [...html.matchAll(/<text x="([^"]+)" y="([^"]+)" text-anchor="(middle|end)">([^<]+)</g)].map((m) => ({ x: +m[1], y: +m[2], axis: m[3], value: Number(m[4].replace("−", "-")) }));
  const across = ticks.filter((t) => t.axis === "middle");
  const up = ticks.filter((t) => t.axis === "end");
  const perX = (across.at(-1)!.x - across[0].x) / (across.at(-1)!.value - across[0].value);
  const perY = (up.at(-1)!.y - up[0].y) / (up.at(-1)!.value - up[0].value);
  const valueAt = (px: number) => up[0].value + (y1 + ((y2 - y1) * (px - x1)) / (x2 - x1) - (up[0].y - 4)) / perY;
  return { gradient: (y2 - y1) / perY / ((x2 - x1) / perX), at: (x: number) => valueAt(across[0].x + (x - across[0].value) * perX), points, bench };
}

describe("the line on the graph is the line the marking uses", () => {
  it("past the elastic limit, only the straight part is used, on 200 benches", () => {
    for (const seed of SEEDS) {
      const drawn = drawnGradient(elastic, seed, "lab-plot__fit");
      const reference = analysisReferences(elastic, seed, carefulRows(elastic, seed)).values.gradient!.value;
      expect(drawn.gradient / reference, `seed ${seed}`).toBeCloseTo(1, 6);
      // The points past the limit are left out, and would have tilted the line.
      const straight = linePoints(drawn.bench, drawn.points);
      expect(straight.length).toBeLessThan(drawn.points.length);
      expect(leastSquares(drawn.points)!.gradient).toBeLessThan(reference * 0.97);
    }
  });

  it("the student's own gradient goes through the middle of the same points", () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const drawn = drawnGradient(elastic, seed, "lab-plot__student", 0.4);
      const straight = linePoints(drawn.bench, drawn.points);
      const mean = (pick: (p: { x: number; y: number }) => number) => straight.reduce((a, p) => a + pick(p), 0) / straight.length;
      expect(drawn.at(mean((p) => p.x))).toBeCloseTo(mean((p) => p.y), 5);
    }
  });

  it("agrees for every other practical that marks a gradient", () => {
    for (const lab of labs.filter((l) => l.graph && l.analysis.some((a) => a.id === "gradient"))) {
      const reference = analysisReferences(lab, 7, carefulRows(lab, 7)).values.gradient!.value;
      expect(drawnGradient(lab, 7, "lab-plot__fit").gradient / reference, lab.title).toBeCloseTo(1, 6);
    }
  });
});

import { isObservation, type Lab, type MeasurementLab } from "./lab-schema";
import type { ContentIndex } from "./loader";
import { proseLatexIssues } from "./latex-check";
import { specFor } from "@/lib/domain/labs/engines";
import { circuitState, equivalentResistance } from "@/lib/domain/simulations/dc-circuit/model";
import { imageDistance } from "@/lib/domain/simulations/optics/model";
import { saltSetupIssues } from "@/lib/domain/simulations/salt-analysis/setup-check";
import { extension } from "@/lib/domain/simulations/spring/model";
import { endpointVolume } from "@/lib/domain/simulations/titration/model";

export interface LabIssue {
  scope: string;
  message: string;
}

/**
 * Checks that need the engine or the whole index: column and analysis names belong to the engine, the graph is
 * one the engine can draw, the subject and subtopics exist, every piece of maths renders, and the bench can show
 * every reading the experiment needs (meters do not go off scale; the end point fits in the burette).
 */
export function validateLabs(index: ContentIndex): LabIssue[] {
  const issues: LabIssue[] = [];
  for (const lab of index.labById.values()) {
    for (const message of labIssues(lab, (id) => index.subtopicById.get(id)?.subject.id ?? null, index.subjectById.has(lab.subjectId))) {
      issues.push({ scope: lab.id, message });
    }
  }
  return issues;
}

/** Problems with one experiment, given where each subtopic lives and whether its subject exists. */
export function labIssues(lab: Lab, subjectOfSubtopic: (id: string) => string | null, subjectExists: boolean): string[] {
  const messages: string[] = [];

  if (!subjectExists) messages.push(`Unknown subject ${lab.subjectId}`);
  for (const id of lab.subtopicIds) {
    const subject = subjectOfSubtopic(id);
    if (!subject) messages.push(`Unknown subtopic ${id}`);
    else if (subject !== lab.subjectId) messages.push(`Subtopic ${id} is not in ${lab.subjectId}`);
  }

  messages.push(...(isObservation(lab) ? saltSetupIssues(lab.setup) : measurementIssues(lab)));

  const prose: Array<[string, string]> = [
    ["title", lab.title],
    ["summary", lab.summary],
    ["objective", lab.objective],
    ...lab.apparatus.map((t, i): [string, string] => [`apparatus ${i + 1}`, t]),
    ...lab.method.map((t, i): [string, string] => [`method ${i + 1}`, t]),
    ["prediction", lab.prediction.prompt],
    ["prediction explanation", lab.prediction.explanation],
    ...lab.prediction.options.map((o): [string, string] => [`prediction option ${o.id}`, o.text]),
    ...(isObservation(lab) ? [] : measurementProse(lab)),
    ...lab.conclusion.flatMap((c): Array<[string, string]> => [
      [`${c.id} prompt`, c.prompt],
      ...(c.kind === "mcq"
        ? [[`${c.id} explanation`, c.explanation] as [string, string], ...c.options.map((o): [string, string] => [`${c.id} option ${o.id}`, o.text])]
        : [[`${c.id} model answer`, c.modelAnswer] as [string, string], ...c.guide.map((g, i): [string, string] => [`${c.id} guide ${i + 1}`, g])]),
    ]),
  ];
  for (const [where, text] of prose) messages.push(...proseLatexIssues(where, text));
  return messages;
}

/** The table, the values to work out and the graph, against what the engine offers. */
function measurementIssues(lab: MeasurementLab): string[] {
  const messages: string[] = [];
  const spec = specFor(lab.setup);
  const columns = lab.table.columns.map((c) => c.id);
  const engineColumns = spec.columns.map((c) => c.id);
  for (const id of columns) if (!engineColumns.includes(id)) messages.push(`table: ${lab.setup.engine} has no column "${id}" (it has ${engineColumns.join(", ")})`);
  for (const id of engineColumns) if (!columns.includes(id)) messages.push(`table: column "${id}" is missing`);
  if (new Set(columns).size !== columns.length) messages.push("table: a column appears twice");

  const analysis = lab.analysis.map((a) => a.id);
  for (const id of analysis) if (!spec.analysis.includes(id)) messages.push(`analysis: ${lab.setup.engine} cannot check "${id}" (it can check ${spec.analysis.join(", ")})`);
  if (!analysis.includes(spec.result)) messages.push(`analysis: must ask for "${spec.result}", the experiment's result`);
  if (new Set(analysis).size !== analysis.length) messages.push("analysis: a value appears twice");

  if (lab.graph) {
    if (!spec.graphs.some(([x, y]) => x === lab.graph?.x && y === lab.graph?.y)) messages.push(`graph: ${lab.setup.engine} cannot plot ${lab.graph.y} against ${lab.graph.x}`);
  } else if (spec.graphs.length > 0) messages.push("graph: this engine's experiments plot a graph; add one");
  if (lab.setup.engine === "titration" && !lab.table.rows.labels) messages.push("table: titration rows need labels (Rough, 1st, …)");

  messages.push(...benchIssues(lab));
  return messages;
}

function measurementProse(lab: MeasurementLab): Array<[string, string]> {
  return [
    ...lab.table.columns.map((c): [string, string] => [`column ${c.id}`, c.label]),
    ...lab.analysis.flatMap((a): Array<[string, string]> => [[`analysis ${a.id}`, a.label], [`analysis ${a.id} hint`, a.hint]]),
    ...(lab.graph ? [["graph title", lab.graph.title] as [string, string]] : []),
  ];
}

/** The bench must be able to show what the experiment asks for. */
function benchIssues(lab: MeasurementLab): string[] {
  const setup = lab.setup;
  if (setup.engine === "dc-circuit") {
    const issues: string[] = [];
    for (const r of setup.resistorChoices) {
      const bench = { ...setup, resistors: setup.arrangement === "single" ? [r] : [r, r], rheostatMax: setup.rheostat.max };
      const top = circuitState(bench, setup.rheostat.min);
      if (top.current > setup.ammeter.max) issues.push(`setup: with R = ${r} Ω the current (${top.current.toFixed(2)} A) goes off the ammeter's scale`);
      if (top.pd > setup.voltmeter.max) issues.push(`setup: with R = ${r} Ω the p.d. (${top.pd.toFixed(2)} V) goes off the voltmeter's scale`);
      if (equivalentResistance(setup.arrangement, bench.resistors) <= 0) issues.push("setup: resistances must be positive");
    }
    return issues;
  }
  if (setup.engine === "spring") {
    const issues: string[] = [];
    const top = (setup.slot * setup.slots * setup.gravity) / 1000;
    // The rule is 50 cm long and the unloaded pointer stands at up to 13 cm.
    const lowest = 13 + extension(top, { k: setup.k.min, zero: 0, limit: setup.limit?.min ?? null, gravity: setup.gravity });
    if (setup.k.min >= setup.k.max) issues.push("setup: k min must be below max");
    if (lowest > 48) issues.push(`setup: fully loaded, the weakest spring's pointer reaches ${lowest.toFixed(1)} cm, off the rule`);
    const asked = lab.analysis.some((a) => a.id === "elasticLimit");
    if (asked !== Boolean(setup.limit)) issues.push("analysis: ask for elasticLimit when, and only when, the setup has a limit");
    if (setup.limit && setup.limit.max > top * 0.8) issues.push("setup: the elastic limit must be passed with a few masses still to add");
    return issues;
  }
  if (setup.engine === "optics") {
    const issues: string[] = [];
    if (setup.focal.min >= setup.focal.max) issues.push("setup: focal min must be below max");
    // With the longest focal length and the nearest object the image is farthest away; it must still reach the screen.
    const farthest = imageDistance(setup.objectDistance.min, setup.focal.max);
    if (farthest === null || farthest > setup.screen.max) issues.push(`setup: at u = ${setup.objectDistance.min} cm the image can fall ${farthest === null ? "nowhere real" : `${farthest.toFixed(1)} cm away`}, off the end of the bench`);
    const nearest = imageDistance(setup.objectDistance.max, setup.focal.min);
    if (nearest !== null && nearest < setup.screen.min) issues.push("setup: the screen cannot come near enough for the farthest object");
    return issues;
  }
  if (setup.engine === "osmosis") {
    const issues: string[] = [];
    const { concentrations: c, isotonic } = setup;
    if (c[0] !== 0 || c.some((v, i) => i > 0 && v <= c[i - 1])) issues.push("setup: concentrations must start at 0 (distilled water) and rise");
    if (isotonic.min >= isotonic.max) issues.push("setup: isotonic min must be below max");
    // At least two solutions on the strong side, so the curve crosses zero well inside the graph.
    if (isotonic.max >= c[c.length - 2]) issues.push("setup: the isotonic point must fall well inside the solutions laid out");
    if (setup.readAt >= c[c.length - 1] || c.includes(setup.readAt)) issues.push("setup: readAt must lie between two of the solutions");
    if (lab.table.rows.max !== c.length || lab.table.rows.min !== c.length) issues.push("table: give one row for each solution (rows.min and rows.max)");
    return issues;
  }
  if (setup.engine === "titration") {
    const issues: string[] = [];
    if (setup.acid.concentration.min >= setup.acid.concentration.max) issues.push("setup: acid concentration min must be below max");
    const largest = endpointVolume({ acidConcentration: setup.acid.concentration.min, baseConcentration: setup.base.concentration, baseVolume: setup.base.volume, ratio: setup.ratio });
    // Each run starts up to 1.6 cm³ down the scale and a rough run may overshoot by a few cm³.
    if (largest + 1.6 + 3 > setup.capacity) issues.push(`setup: the largest titre (${largest.toFixed(2)} cm³) does not fit in a ${setup.capacity} cm³ burette with room to spare`);
    if (largest < 10) issues.push(`setup: titres under 10 cm³ are too small to measure well (${largest.toFixed(2)} cm³)`);
    return issues;
  }
  return [];
}

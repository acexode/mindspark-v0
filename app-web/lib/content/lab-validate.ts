import type { Lab } from "./lab-schema";
import type { ContentIndex } from "./loader";
import { proseLatexIssues } from "./latex-check";
import { ENGINE_SPECS } from "@/lib/domain/labs/engines";
import { circuitState, equivalentResistance } from "@/lib/domain/simulations/dc-circuit/model";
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
  const spec = ENGINE_SPECS[lab.setup.engine];

  if (!subjectExists) messages.push(`Unknown subject ${lab.subjectId}`);
  for (const id of lab.subtopicIds) {
    const subject = subjectOfSubtopic(id);
    if (!subject) messages.push(`Unknown subtopic ${id}`);
    else if (subject !== lab.subjectId) messages.push(`Subtopic ${id} is not in ${lab.subjectId}`);
  }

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

  const prose: Array<[string, string]> = [
    ["title", lab.title],
    ["summary", lab.summary],
    ["objective", lab.objective],
    ...lab.apparatus.map((t, i): [string, string] => [`apparatus ${i + 1}`, t]),
    ...lab.method.map((t, i): [string, string] => [`method ${i + 1}`, t]),
    ["prediction", lab.prediction.prompt],
    ["prediction explanation", lab.prediction.explanation],
    ...lab.prediction.options.map((o): [string, string] => [`prediction option ${o.id}`, o.text]),
    ...lab.table.columns.map((c): [string, string] => [`column ${c.id}`, c.label]),
    ...lab.analysis.flatMap((a): Array<[string, string]> => [[`analysis ${a.id}`, a.label], [`analysis ${a.id} hint`, a.hint]]),
    ...(lab.graph ? [["graph title", lab.graph.title] as [string, string]] : []),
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

/** The bench must be able to show what the experiment asks for. */
function benchIssues(lab: Lab): string[] {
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

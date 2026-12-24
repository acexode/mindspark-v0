import { z } from "zod";
import { measuredSetupSchema, saltSetup } from "./lab-setups";
import { ID_PATTERNS } from "./schema";

export { LAB_ENGINES } from "./lab-setups";
export type { CircuitSetup, LabEngineName, LabSetup, MeasuredEngineName, MeasuredSetup, PendulumSetup, SaltSetup, TitrationSetup } from "./lab-setups";

/**
 * Virtual practical experiments: one JSON file per experiment, `content/labs/<subject-slug>/<lab-slug>.json`.
 * Id grammar: `{level}.{subject}.lab.{slug}`, for example `sec.physics.lab.simple-pendulum`. Contract:
 * docs/content-authoring-guide.md §8f.
 *
 * Two kinds. A *measurement* experiment fills a table of readings, plots it and works out values. An *observation*
 * practical (`"kind": "observation"`, today salt analysis) fills a notebook of tests, observations and inferences and
 * names what was found. Both start with a prediction and end with conclusion questions.
 *
 * The experiment names an engine (code in `features/labs/engines/` with its model in `lib/domain/simulations/`) and
 * says how it is set up (`lab-setups.ts`): starting values, allowed ranges, the prediction, the results-table columns, the graph, the
 * values the student works out, and the conclusion questions. `toPublicLab()` strips the answer key (prediction
 * answer, tolerances, marking guides, model answers) before an experiment reaches the browser.
 */

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const LAB_ID_PATTERN = new RegExp(`^(sec|ug)\\.${SLUG}\\.lab\\.${SLUG}$`);

const prose = z.string().trim().min(2);
const OPTION_IDS = ["a", "b", "c", "d"] as const;

const optionSchema = z.object({ id: z.enum(OPTION_IDS), text: prose.max(240) });

const mcqFields = {
  prompt: prose.max(400),
  options: z.array(optionSchema).min(3).max(4),
  correctOptionId: z.enum(OPTION_IDS),
  explanation: prose.max(800),
};

const columnSchema = z.object({
  /** An engine column name (validated against the engine). */
  id: z.string().regex(/^[a-zA-Z]+$/),
  /** What heads the column; may hold maths in $…$. */
  label: prose.max(40),
  unit: z.string().max(20),
  /** Decimal places the student writes; derived columns are checked to half of the last place. */
  decimals: z.number().int().min(0).max(4),
});

const toleranceSchema = z
  .object({ percent: z.number().positive().max(50).optional(), absolute: z.number().positive().optional() })
  .refine((t) => t.percent !== undefined || t.absolute !== undefined, "Give a percent or an absolute tolerance");

const analysisSchema = z.object({
  /** An engine analysis name (validated against the engine). */
  id: z.string().regex(/^[a-zA-Z]+$/),
  label: prose.max(80),
  unit: z.string().max(20),
  decimals: z.number().int().min(0).max(4),
  /** How to work it out, shown with the box. */
  hint: prose.max(300),
  tolerance: toleranceSchema,
});

const conclusionSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().regex(/^c\d+$/),
    kind: z.literal("short"),
    prompt: prose.max(400),
    /** One mark per point, marked like a WAEC/NECO theory answer. */
    guide: z.array(prose.max(300)).min(2).max(6),
    modelAnswer: prose.max(1200),
  }),
  z.object({ id: z.string().regex(/^c\d+$/), kind: z.literal("mcq"), ...mcqFields }),
]);

const commonFields = {
  id: z.string().regex(LAB_ID_PATTERN, "Invalid lab id"),
  subjectId: z.string().regex(ID_PATTERNS.subject, "Invalid subject id"),
  title: prose.max(80),
  /** One line for the Labs list. */
  summary: prose.max(160),
  examinedBy: z.array(z.enum(["WAEC", "NECO", "JAMB", "NABTEB"])).min(1),
  minutes: z.number().int().min(5).max(120),
  subtopicIds: z.array(z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id")).min(1).max(6),
  objective: prose.max(300),
  apparatus: z.array(prose.max(120)).min(2).max(12),
  /** The method in short numbered steps, as a practical instruction sheet gives it. */
  method: z.array(prose.max(300)).min(2).max(10),
  prediction: z.object(mcqFields),
  conclusion: z.array(conclusionSchema).min(2).max(6),
  /** Words in a bank question's stem that mark it as being about this experiment ("pendulum", "titre"). */
  practiceMatch: z.array(z.string().trim().min(3).max(40)).min(1).max(12),
};

const measurementLab = z.object({
  ...commonFields,
  kind: z.literal("measurement").optional(),
  setup: measuredSetupSchema,
  table: z.object({
    columns: z.array(columnSchema).min(2).max(7),
    rows: z.object({ min: z.number().int().min(2).max(12), max: z.number().int().min(2).max(12), labels: z.array(z.string().max(20)).optional() }),
  }),
  graph: z.object({ x: z.string(), y: z.string(), title: prose.max(80) }).optional(),
  analysis: z.array(analysisSchema).min(1).max(4),
});

const observationLab = z.object({ ...commonFields, kind: z.literal("observation"), setup: saltSetup });

export const labSchema = z
  .discriminatedUnion("kind", [measurementLab, observationLab])
  .superRefine((lab, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path });
    if (!lab.id.startsWith(`${lab.subjectId}.lab.`)) issue("id must start with the subject id then .lab.", ["id"]);
    if (lab.kind !== "observation") {
      if (lab.table.rows.min > lab.table.rows.max) issue("rows.min is above rows.max", ["table", "rows"]);
      if (lab.table.rows.labels && lab.table.rows.labels.length !== lab.table.rows.max) issue("Give one row label per row (rows.max)", ["table", "rows", "labels"]);
    }
    const ids = new Set(lab.conclusion.map((c) => c.id));
    if (ids.size !== lab.conclusion.length) issue("Two conclusion questions share an id", ["conclusion"]);
    const mcqs: Array<[(string | number)[], { options: { id: string }[]; correctOptionId: string }]> = [[["prediction"], lab.prediction]];
    lab.conclusion.forEach((c, i) => {
      if (c.kind === "mcq") mcqs.push([["conclusion", i], c]);
    });
    for (const [path, q] of mcqs) {
      if (q.options.map((o) => o.id).join("") !== "abcd".slice(0, q.options.length)) issue("Options must be a, b, c (and d), in order", [...path, "options"]);
      if (!q.options.some((o) => o.id === q.correctOptionId)) issue("correctOptionId is not one of the options", [...path, "correctOptionId"]);
    }
  });

export type Lab = z.infer<typeof labSchema>;
export type MeasurementLab = z.infer<typeof measurementLab>;
export type ObservationLab = z.infer<typeof observationLab>;
export type LabColumn = MeasurementLab["table"]["columns"][number];
export type LabAnalysisItem = MeasurementLab["analysis"][number];
export type LabConclusion = Lab["conclusion"][number];

export function isObservation(lab: Lab): lab is ObservationLab {
  return lab.kind === "observation";
}

/** The parts of the answer key every kind of experiment has, taken out. */
function publicCommon<T extends Lab>({ prediction, conclusion, practiceMatch: _match, ...rest }: T) {
  void _match;
  return {
    ...rest,
    prediction: { prompt: prediction.prompt, options: prediction.options },
    conclusion: conclusion.map((c) => (c.kind === "mcq" ? { id: c.id, kind: c.kind, prompt: c.prompt, options: c.options } : { id: c.id, kind: c.kind, prompt: c.prompt, points: c.guide.length })),
  };
}

function publicMeasurement(lab: MeasurementLab) {
  const { analysis, ...rest } = publicCommon(lab);
  return { ...rest, analysis: analysis.map(({ tolerance: _t, ...item }) => (void _t, item)) };
}

export type PublicMeasurementLab = ReturnType<typeof publicMeasurement>;
export type PublicObservationLab = ReturnType<typeof publicCommon<ObservationLab>>;
export type PublicLab = PublicMeasurementLab | PublicObservationLab;

/** An experiment as the browser may see it: no prediction answer, no tolerances, no marking guides or model answers. */
export function toPublicLab(lab: Lab): PublicLab {
  return isObservation(lab) ? publicCommon(lab) : publicMeasurement(lab);
}

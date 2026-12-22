import { z } from "zod";
import { ID_PATTERNS } from "./schema";

/**
 * Virtual practical experiments: one JSON file per experiment, `content/labs/<subject-slug>/<lab-slug>.json`.
 * Id grammar: `{level}.{subject}.lab.{slug}`, for example `sec.physics.lab.simple-pendulum`. Contract:
 * docs/content-authoring-guide.md §8f.
 *
 * The experiment names an engine (code in `features/labs/engines/` with its model in `lib/domain/simulations/`) and
 * says how it is set up: starting values, allowed ranges, the prediction, the results-table columns, the graph, the
 * values the student works out, and the conclusion questions. `toPublicLab()` strips the answer key (prediction
 * answer, tolerances, marking guides, model answers) before an experiment reaches the browser.
 */

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const LAB_ID_PATTERN = new RegExp(`^(sec|ug)\\.${SLUG}\\.lab\\.${SLUG}$`);
export const LAB_ENGINES = ["pendulum", "dc-circuit", "titration"] as const;
export type LabEngineName = (typeof LAB_ENGINES)[number];

const prose = z.string().trim().min(2);
const OPTION_IDS = ["a", "b", "c", "d"] as const;

/** A setting the student changes, in the unit the table records it in. */
const rangeSchema = z
  .object({ min: z.number(), max: z.number(), step: z.number().positive(), start: z.number() })
  .refine((r) => r.min < r.max, "min must be below max")
  .refine((r) => r.start >= r.min && r.start <= r.max, "start must lie between min and max");

const meterSchema = z.object({ max: z.number().positive(), step: z.number().positive() });

const pendulumSetup = z.object({
  engine: z.literal("pendulum"),
  /** Length of the pendulum, metres. */
  length: rangeSchema,
  oscillations: z.number().int().min(5).max(50),
  /** Acceleration of free fall at the bench, m s⁻². 9.78 in Nigeria. */
  gravity: z.number().min(9.7).max(9.9),
  /** Standard deviation of the stopwatch reaction error per run, seconds. */
  reactionSd: z.number().min(0).max(0.5),
  amplitudeDegrees: z.number().min(2).max(10),
});

const circuitSetup = z.object({
  engine: z.literal("dc-circuit"),
  emf: z.number().positive().max(24),
  internalResistance: z.number().min(0).max(5),
  arrangement: z.enum(["single", "series", "parallel"]),
  /** Plausible resistor values in ohms; the attempt's seed picks the one(s) under test. */
  resistorChoices: z.array(z.number().positive()).min(1).max(20),
  /** Rheostat setting in ohms. */
  rheostat: rangeSchema,
  ammeter: meterSchema,
  voltmeter: meterSchema,
});

const solution = z.object({ name: prose.max(60), formula: z.string().trim().min(1).max(40) });

const titrationSetup = z.object({
  engine: z.literal("titration"),
  /** The acid in the burette; its concentration is the unknown, drawn from this range by the seed. */
  acid: solution.extend({ concentration: z.object({ min: z.number().positive(), max: z.number().positive() }) }),
  /** The base pipetted into the flask: concentration in mol dm⁻³ and volume in cm³ are given to the student. */
  base: solution.extend({ concentration: z.number().positive(), volume: z.number().positive().max(50) }),
  /** From the balanced equation: `acid` mol of acid react with `base` mol of base. */
  ratio: z.object({ acid: z.number().int().positive(), base: z.number().int().positive() }),
  indicator: z.enum(["methyl-orange", "phenolphthalein"]),
  capacity: z.number().positive().max(100),
});

export const labSetupSchema = z.discriminatedUnion("engine", [pendulumSetup, circuitSetup, titrationSetup]);
export type LabSetup = z.infer<typeof labSetupSchema>;
export type PendulumSetup = z.infer<typeof pendulumSetup>;
export type CircuitSetup = z.infer<typeof circuitSetup>;
export type TitrationSetup = z.infer<typeof titrationSetup>;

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

export const labSchema = z
  .object({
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
    setup: labSetupSchema,
    prediction: z.object(mcqFields),
    table: z.object({
      columns: z.array(columnSchema).min(2).max(6),
      rows: z.object({ min: z.number().int().min(2).max(10), max: z.number().int().min(2).max(12), labels: z.array(z.string().max(20)).optional() }),
    }),
    graph: z.object({ x: z.string(), y: z.string(), title: prose.max(80) }).optional(),
    analysis: z.array(analysisSchema).min(1).max(4),
    conclusion: z.array(conclusionSchema).min(2).max(6),
    /** Words in a bank question's stem that mark it as being about this experiment ("pendulum", "titre"). */
    practiceMatch: z.array(z.string().trim().min(3).max(40)).min(1).max(8),
  })
  .superRefine((lab, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path });
    if (!lab.id.startsWith(`${lab.subjectId}.lab.`)) issue("id must start with the subject id then .lab.", ["id"]);
    if (lab.table.rows.min > lab.table.rows.max) issue("rows.min is above rows.max", ["table", "rows"]);
    if (lab.table.rows.labels && lab.table.rows.labels.length !== lab.table.rows.max) issue("Give one row label per row (rows.max)", ["table", "rows", "labels"]);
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
export type LabColumn = Lab["table"]["columns"][number];
export type LabAnalysisItem = Lab["analysis"][number];
export type LabConclusion = Lab["conclusion"][number];

/** An experiment as the browser may see it: no prediction answer, no tolerances, no marking guides or model answers. */
export function toPublicLab(lab: Lab) {
  const { prediction, analysis, conclusion, practiceMatch: _match, ...rest } = lab;
  void _match;
  return {
    ...rest,
    prediction: { prompt: prediction.prompt, options: prediction.options },
    analysis: analysis.map(({ tolerance: _t, ...item }) => (void _t, item)),
    conclusion: conclusion.map((c) => (c.kind === "mcq" ? { id: c.id, kind: c.kind, prompt: c.prompt, options: c.options } : { id: c.id, kind: c.kind, prompt: c.prompt, points: c.guide.length })),
  };
}

export type PublicLab = ReturnType<typeof toPublicLab>;

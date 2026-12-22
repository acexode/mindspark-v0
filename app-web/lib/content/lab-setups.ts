import { z } from "zod";
import { SALT_IDS } from "@/lib/domain/simulations/salt-analysis/ions";
import { TEST_IDS } from "@/lib/domain/simulations/salt-analysis/reactions";

/**
 * How each engine's bench is set up in an experiment file: the `setup` object, one shape per engine. Which columns,
 * graphs and values each engine offers is in `lib/domain/labs/engines.ts`.
 */

/** Engines whose experiments fill a table of readings. */
export const MEASURED_ENGINES = ["pendulum", "dc-circuit", "titration", "osmosis", "optics", "spring"] as const;
export type MeasuredEngineName = (typeof MEASURED_ENGINES)[number];
/** Every engine, the observation practicals' included. */
export const LAB_ENGINES = [...MEASURED_ENGINES, "salt-analysis"] as const;
export type LabEngineName = (typeof LAB_ENGINES)[number];

const prose = z.string().trim().min(2);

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
  /** Brass bobs to change between, grams. With them the experiment varies the mass and keeps `length.start` fixed. */
  bobs: z.array(z.number().int().positive().max(500)).min(4).max(6).optional(),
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

const osmosisSetup = z.object({
  engine: z.literal("osmosis"),
  tissue: z.enum(["potato", "yam"]),
  /** The solute, and about how many particles each formula unit gives in water (sugar 1, sodium chloride 1.9). */
  solute: z.object({ name: prose.max(40), particles: z.number().min(1).max(2) }),
  /** The solutions laid out, mol dm⁻³, starting with distilled water. */
  concentrations: z.array(z.number().min(0).max(2)).min(5).max(6),
  /** The concentration with no change is the unknown, drawn from this range by the seed. */
  isotonic: z.object({ min: z.number().positive(), max: z.number().positive() }),
  minutes: z.number().int().min(20).max(180),
  /** A concentration between two tubes, for the student to read a percentage change off their curve. */
  readAt: z.number().positive(),
});

const opticsSetup = z.object({
  engine: z.literal("optics"),
  element: z.enum(["lens", "mirror"]),
  /** Focal length in cm: the unknown, drawn from this range by the seed. */
  focal: z.object({ min: z.number().min(5), max: z.number().max(40) }),
  /** Width of the lens or mirror, cm: a wider one makes the sharp position easier to judge. */
  aperture: z.number().min(2).max(8),
  /** Object distance u, cm. */
  objectDistance: rangeSchema,
  /** Screen distance v, cm. */
  screen: rangeSchema,
});

const springSetup = z.object({
  engine: z.literal("spring"),
  /** Force constant in N m⁻¹: the unknown, drawn from this range by the seed. */
  k: z.object({ min: z.number().min(5), max: z.number().max(200) }),
  /** Load at the elastic limit, N, drawn by the seed. Leave it out and the spring obeys Hooke's law throughout. */
  limit: z.object({ min: z.number().positive(), max: z.number().positive() }).optional(),
  /** Each slotted mass in grams, and how many there are. */
  slot: z.number().int().min(10).max(200),
  slots: z.number().int().min(5).max(10),
  gravity: z.number().min(9.7).max(10),
});

/** The salt analysis bench: which salts the bottle may hold, and which tests are laid out. */
export const saltSetup = z
  .object({
    engine: z.literal("salt-analysis"),
    /** The unknown is drawn from these by the attempt's seed. */
    salts: z.array(z.enum(SALT_IDS)).min(4).max(12),
    /** The letter on the bottle. */
    bottle: z.string().regex(/^[A-Z]$/),
    tests: z.array(z.enum(TEST_IDS)).min(4),
    /** Barium chloride, or barium nitrate where a lead salt may be in the bottle (lead chloride is a white precipitate too). */
    barium: z.enum(["chloride", "nitrate"]),
  });

/** Setups for experiments with a table of readings. An observation practical has its own setup (`saltSetup`). */
export const measuredSetupSchema = z.discriminatedUnion("engine", [pendulumSetup, circuitSetup, titrationSetup, osmosisSetup, opticsSetup, springSetup]);
export type MeasuredSetup = z.infer<typeof measuredSetupSchema>;
export type LabSetup = MeasuredSetup | SaltSetup;
export type SaltSetup = z.infer<typeof saltSetup>;
export type PendulumSetup = z.infer<typeof pendulumSetup>;
export type CircuitSetup = z.infer<typeof circuitSetup>;
export type SpringSetup = z.infer<typeof springSetup>;
export type OpticsSetup = z.infer<typeof opticsSetup>;
export type OsmosisSetup = z.infer<typeof osmosisSetup>;
export type TitrationSetup = z.infer<typeof titrationSetup>;

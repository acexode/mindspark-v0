import { z } from "zod";
import { ID_PATTERNS, provenanceSchema } from "./schema";

/**
 * Prepared skill outputs: written ahead for a subtopic from its lesson,
 * reviewed, and stored as content so they work offline and cost nothing per
 * student. File: `topics/<topic>/skills/<subtopic-slug>.<skill-id>.json`.
 * Id grammar: `{subtopicId}.{skillId}`.
 *
 * The output shapes (NotesSheet, CardSet) are the renderers' contracts and
 * will be shared with live generation later (docs/skills-implementation-plan.md §4).
 */

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const PREPARED_SKILL_ID_PATTERN = new RegExp(`^(sec|ug)\\.${SLUG}\\.${SLUG}\\.${SLUG}\\.${SLUG}$`);

/** A short quote from the lesson the item came from (see lib/domain/skills/grounding.ts). */
const sourceRef = z.string().min(6).max(160);
const noteText = z.string().min(3).max(200);

/* --------------------------------------------------------------- notes */

export const notesItemSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("point"),
    text: noteText,
    emphasis: z.enum(["highlight", "underline", "circle"]).optional(),
    sourceRef: sourceRef.optional(),
  }),
  z.object({
    kind: z.literal("math"),
    /** Bare LaTeX, no `$`. */
    latex: z.string().min(1).max(240),
    note: z.string().max(140).optional(),
    sourceRef: sourceRef.optional(),
  }),
  z.object({
    kind: z.literal("definition"),
    term: z.string().min(2).max(60),
    meaning: noteText,
    sourceRef: sourceRef.optional(),
  }),
  z.object({
    kind: z.literal("figure"),
    /** The `src` of an image block in the same lesson: our own figures only. */
    figureId: z.string().min(1),
    caption: z.string().min(3).max(140),
  }),
  /** A margin annotation beside the item before it: "examiners love this". */
  z.object({
    kind: z.literal("arrow-note"),
    text: z.string().min(2).max(60),
    sourceRef: sourceRef.optional(),
  }),
]);

export const notesSheetSchema = z.object({
  title: z.string().min(2).max(80),
  sections: z
    .array(
      z.object({
        heading: z.string().min(2).max(60),
        items: z.array(notesItemSchema).min(1).max(10),
      }),
    )
    .min(1)
    .max(7),
  /** Cornell left column. */
  cues: z.array(z.object({ question: z.string().min(5).max(120), sectionIndex: z.number().int().nonnegative() })).optional(),
  /** Cornell bottom summary. */
  summary: z.string().min(10).max(400).optional(),
});

/* --------------------------------------------------------------- cards */

export const CARD_TAGS = ["definition", "formula", "fact", "tip", "warning", "mnemonic"] as const;

export const cardSetSchema = z.object({
  title: z.string().min(2).max(80),
  cards: z
    .array(
      z.object({
        id: z.string().regex(/^c\d{1,2}$/, "Card ids are c1, c2, …"),
        /** Markdown with `$…$` maths. */
        front: z.string().min(3).max(220),
        back: z.string().min(3).max(320).optional(),
        tag: z.enum(CARD_TAGS).optional(),
        /** Maps to the --note-1 … --note-6 tokens. */
        colour: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]).optional(),
        sourceRef: sourceRef.optional(),
      }),
    )
    .min(1)
    .max(12),
});

/* --------------------------------------------------------- the file */

const fileBase = {
  id: z.string().regex(PREPARED_SKILL_ID_PATTERN, "Invalid prepared skill id"),
  subtopicId: z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id"),
  /** A skill id from lib/domain/skills/catalogue. */
  skill: z.string().regex(new RegExp(`^${SLUG}$`)),
  provenance: provenanceSchema,
};

export const preparedSkillFileSchema = z
  .discriminatedUnion("kind", [
    z.object({ ...fileBase, kind: z.literal("notes"), output: notesSheetSchema }),
    z.object({ ...fileBase, kind: z.literal("cards"), output: cardSetSchema }),
  ])
  .superRefine((file, ctx) => {
    if (file.id !== `${file.subtopicId}.${file.skill}`) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Prepared skill id must be `{subtopicId}.{skill}`", path: ["id"] });
    }
  });

export type NotesItem = z.infer<typeof notesItemSchema>;
export type NotesSheet = z.infer<typeof notesSheetSchema>;
export type CardSet = z.infer<typeof cardSetSchema>;
export type SkillCard = CardSet["cards"][number];
export type PreparedSkill = z.infer<typeof preparedSkillFileSchema>;
export type PreparedOutputKind = PreparedSkill["kind"];

/** Renderers whose outputs can be prepared as content. The registry guard checks prepared skills against this. */
export const PREPARED_OUTPUT_KINDS: readonly PreparedOutputKind[] = ["notes", "cards"];

/* ----------------------------------------------------------- limits */

/** A notes sheet should fit one or two printed A4 pages. */
export const MAX_NOTES_ITEMS = 30;
/** Sticky notes stay short: one idea each. */
export const MAX_CARD_WORDS = 25;
export const MIN_CARDS = 6;

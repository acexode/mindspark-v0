import { z } from "zod";
import { ID_PATTERNS, provenanceSchema } from "./schema";

/**
 * Quick revision cards: one printable summary sheet per topic, written from
 * that topic's lessons. File: `topics/<topic>/<topic>.revision.json`.
 * Id grammar: `{topicId}.revision`, e.g. `sec.biology.cell-biology.revision`.
 *
 * Every item names the subtopic whose lesson it came from, so a card stays
 * traceable to what we teach and the validator can check it.
 */

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const REVISION_ID_PATTERN = new RegExp(`^(sec|ug)\\.${SLUG}\\.${SLUG}\\.revision$`);

const topicId = z.string().regex(ID_PATTERNS.topic, "Invalid topic id");
const subtopicId = z.string().regex(ID_PATTERNS.subtopic, "Invalid subtopic id");
const sectionTitle = z.string().min(2).max(60);

const definitionItem = z.object({
  term: z.string().min(1).max(80),
  text: z.string().min(5).max(320),
  subtopicId,
});

const formulaItem = z.object({
  label: z.string().min(2).max(80),
  latex: z.string().min(1),
  /** What the symbols mean, units, or when to use it. */
  note: z.string().max(240).optional(),
  subtopicId,
});

const pointItem = z.object({
  text: z.string().min(5).max(320),
  subtopicId,
});

export const revisionSectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("definitions"), title: sectionTitle, items: z.array(definitionItem).min(1).max(14) }),
  z.object({ kind: z.literal("formulas"), title: sectionTitle, items: z.array(formulaItem).min(1).max(14) }),
  /** Key facts, rules and steps worth remembering. */
  z.object({ kind: z.literal("facts"), title: sectionTitle, items: z.array(pointItem).min(1).max(14) }),
  /** Exam tips and common mistakes, drawn from the lessons' exam-tip and warning callouts. */
  z.object({ kind: z.literal("tips"), title: sectionTitle, items: z.array(pointItem).min(1).max(8) }),
  z.object({
    kind: z.literal("table"),
    title: sectionTitle,
    headers: z.array(z.string().min(1)).min(2).max(5),
    rows: z.array(z.array(z.string())).min(1).max(12),
    subtopicId,
  }),
  z.object({
    kind: z.literal("diagram"),
    title: sectionTitle,
    /** A file under public/figures/revision/. */
    src: z.string().regex(/^\/figures\/revision\/[a-z0-9-]+\/[a-z0-9-]+\.svg$/, "Diagrams live in /figures/revision/<subject>/<name>.svg"),
    alt: z.string().min(10),
    caption: z.string().max(200).optional(),
    subtopicId,
  }),
]);

export const revisionCardSchema = z
  .object({
    id: z.string().regex(REVISION_ID_PATTERN, "Invalid revision card id"),
    topicId,
    title: z.string().min(2),
    /** One line on what the topic is about, shown under the title. */
    summary: z.string().min(10).max(220),
    sections: z.array(revisionSectionSchema).min(2).max(10),
    provenance: provenanceSchema,
  })
  .superRefine((card, ctx) => {
    if (card.id !== `${card.topicId}.revision`) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Revision card id must be `{topicId}.revision`", path: ["id"] });
    }
  });

export type RevisionSection = z.infer<typeof revisionSectionSchema>;
export type RevisionCard = z.infer<typeof revisionCardSchema>;

/** A card is for one sitting: past this many points it stops being a summary. */
export const MAX_REVISION_POINTS = 48;

/** Points on a card: list items, table rows, and one per diagram. */
export function revisionPointCount(card: RevisionCard): number {
  return card.sections.reduce((sum, s) => sum + ("items" in s ? s.items.length : s.kind === "table" ? s.rows.length : 1), 0);
}

/** Every subtopic a card cites, in order of first appearance. */
export function citedSubtopicIds(card: RevisionCard): string[] {
  const ids: string[] = [];
  for (const section of card.sections) {
    const own = "items" in section ? section.items.map((item) => item.subtopicId) : [section.subtopicId];
    for (const id of own) if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

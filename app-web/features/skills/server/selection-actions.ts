"use server";

import { z } from "zod";
import { getLesson, getPreparedSkill } from "@/lib/content/loader";
import type { CardSet } from "@/lib/content/skills-schema";
import { MAX_SELECTION_CHARS, resolveSelection } from "@/lib/domain/skills/selection";
import { groundLiveNotes, liveNotesSchema, preparedNotesForSelection, selectionNotesPrompt, selectionNotesSystem } from "@/lib/domain/skills/selection-notes";
import { runStructuredTask } from "@/lib/server/ai/structured";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";

export type SelectionNotesResult =
  | { status: "ready"; source: "prepared" | "live"; set: CardSet }
  /** No model could write them, or what it wrote did not hold up against the passage. */
  | { status: "unavailable"; reason: "no-model" | "ungrounded" }
  /** Today's tutor time is used up (or Mindspark's daily ceiling is reached). */
  | { status: "unavailable"; reason: "limited"; kind: LimitKind }
  | { status: "invalid" };

const requestSchema = z.object({
  subtopicId: z.string().min(1).max(200),
  selection: z.object({
    text: z.string().trim().min(3).max(MAX_SELECTION_CHARS),
    blocks: z.array(z.number().int().min(0).max(1000)).max(40),
  }),
});

/**
 * Sticky notes from a highlighted passage: reviewed notes first, then the
 * model, grounded against the lesson's own text (read here, never the client's).
 * Nothing is saved and nothing touches mastery.
 */
export async function makeSelectionNotes(input: unknown): Promise<SelectionNotesResult> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" };
  const lesson = getLesson(parsed.data.subtopicId);
  const selection = lesson ? resolveSelection(lesson.blocks, parsed.data.selection) : null;
  if (!lesson || !selection || !selection.passage) return { status: "invalid" };

  const prepared = getPreparedSkill(lesson.subtopicId, "sticky-notes");
  if (prepared?.kind === "cards") {
    const set = preparedNotesForSelection(prepared.output, selection.passage, selection.quote);
    if (set) return { status: "ready", source: "prepared", set };
  }

  const result = await runStructuredTask({
    task: "selection-notes",
    schema: liveNotesSchema,
    system: selectionNotesSystem(curriculumOf(await readProfileOrDefault())),
    prompt: selectionNotesPrompt(selection.passage),
    data: [{ label: "highlight", text: selection.quote }],
    maxTokens: 700,
    tier: "careful",
  });
  if (!result.ok) return result.limited ? { status: "unavailable", reason: "limited", kind: result.limited } : { status: "unavailable", reason: "no-model" };
  const set = groundLiveNotes(result.value, selection.passage, selection.quote);
  return set ? { status: "ready", source: "live", set } : { status: "unavailable", reason: "ungrounded" };
}

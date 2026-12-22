import type { EvidenceEvent } from "@/lib/domain/evidence/types";

/**
 * The worked examples a student has walked through to the end: an `end` event for each (evidence only; a walkthrough
 * never changes mastery). Ids are `{subtopicId}.weNN`.
 */
export function walkedThrough(events: readonly EvidenceEvent[]): Set<string> {
  const done = new Set<string>();
  for (const e of events) if (e.k === "worked-example" && e.act === "end") done.add(e.ex);
  return done;
}

/** "2 of 3 walked through", "All 2 walked through", or null when none is. */
export function walkedLabel(ids: readonly string[], walked: ReadonlySet<string>): string | null {
  const n = ids.filter((id) => walked.has(id)).length;
  if (n === 0) return null;
  return n === ids.length ? (n === 1 ? "Walked through" : `All ${n} walked through`) : `${n} of ${ids.length} walked through`;
}

/**
 * The example to point a student to: one tagged with the mistake being talked about first, then one they have not
 * walked through yet, then the first. Null when there are none.
 */
export function pickExample<T extends { id: string; misconceptionIds?: readonly string[] }>(
  examples: readonly T[],
  walked: ReadonlySet<string>,
  misconceptionId?: string,
): T | null {
  const tagged = misconceptionId ? examples.filter((e) => e.misconceptionIds?.includes(misconceptionId)) : [];
  const pool = tagged.length > 0 ? tagged : examples;
  return pool.find((e) => !walked.has(e.id)) ?? pool[0] ?? null;
}

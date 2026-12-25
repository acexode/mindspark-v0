import type { RevisionCard } from "@/lib/content/revision-schema";

// Apart from the schema, so a page that only shows a card does not carry the code that checks one.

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

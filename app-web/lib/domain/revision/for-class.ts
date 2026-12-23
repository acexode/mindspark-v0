import type { RevisionCard, RevisionSection } from "@/lib/content/revision-schema";

/**
 * A card covers a whole topic, and a junior topic runs from JSS1 to JSS3. This keeps only the lines whose lesson the
 * student can open, so a JSS1 student is not asked to revise JSS3 work. Null when nothing is left.
 */
export function cardForSubtopics(card: RevisionCard, subtopics: ReadonlyArray<{ id: string; name: string }>): RevisionCard | null {
  const open = new Set(subtopics.map((s) => s.id));
  let trimmed = false;
  const keep = (line: { subtopicId: string }) => {
    if (!open.has(line.subtopicId)) trimmed = true;
    return open.has(line.subtopicId);
  };
  const sections = card.sections.flatMap((section): RevisionSection[] => {
    if (!("items" in section)) return keep(section) ? [section] : [];
    const items = (section.items as Array<{ subtopicId: string }>).filter(keep);
    return items.length > 0 ? [{ ...section, items } as RevisionSection] : [];
  });
  if (sections.length === 0) return null;
  if (!trimmed) return card;
  const cited = new Set(sections.flatMap((s) => ("items" in s ? s.items.map((i) => i.subtopicId) : [s.subtopicId])));
  // The written summary names the whole topic; a trimmed card names what is on it.
  return { ...card, sections, summary: `${subtopics.filter((s) => cited.has(s.id)).map((s) => s.name).join("; ")}.` };
}

/** Questions about one passage belong together: a student should read it once, not come back to it four times. */
type OnPassage = { id: string; passageId?: string };

/** The questions to choose the next one from: what is left on the passage just used, while there is any. */
export function stayOnPassage<T extends OnPassage>(pool: readonly T[], answeredIds: readonly string[]): T[] {
  const last = pool.find((q) => q.id === answeredIds[answeredIds.length - 1]);
  if (!last?.passageId) return [...pool];
  const rest = pool.filter((q) => q.passageId === last.passageId && !answeredIds.includes(q.id));
  return rest.length > 0 ? rest : [...pool];
}

/** The same paper with each passage's questions brought up behind the first of them. */
export function groupByPassage<T extends OnPassage>(paper: readonly T[]): T[] {
  const placed = new Set<string>();
  return paper.flatMap((q) => {
    if (!q.passageId) return [q];
    if (placed.has(q.passageId)) return [];
    placed.add(q.passageId);
    return paper.filter((other) => other.passageId === q.passageId);
  });
}

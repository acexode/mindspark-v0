import { getPassage } from "./loader";
import type { Passage } from "./schema";

/** The passages these questions are about, by id, for the screens that show one beside its question. */
export function passagesFor(questions: ReadonlyArray<{ passageId?: string }>): Record<string, Passage> {
  const ids = new Set(questions.flatMap((q) => (q.passageId ? [q.passageId] : [])));
  return Object.fromEntries([...ids].flatMap((id) => (getPassage(id) ? [[id, getPassage(id)!] as const] : [])));
}

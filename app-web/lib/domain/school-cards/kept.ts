import type { SchoolTerm } from "@/lib/domain/academic-planning/types";
import type { KeptCard, MyCard } from "./types";

/** Newest first: by school year, then term, then when it was published. */
const newestFirst = (a: Pick<MyCard, "card">, b: Pick<MyCard, "card">) =>
  b.card.year.localeCompare(a.card.year) || b.card.term - a.card.term || b.card.publishedAt.localeCompare(a.card.publishedAt);

/** The school's own cards and the copies kept from schools before. Where there are both, the school's: it has any later correction. */
export function allCards(live: readonly Omit<MyCard, "broughtIn">[], kept: readonly KeptCard[]): MyCard[] {
  const theirs = new Set(live.map((c) => c.sheetId));
  return [
    ...live.map(({ schoolId, sheetId, card }) => ({ schoolId, sheetId, card, broughtIn: false })),
    ...kept.filter((k) => !theirs.has(k.sheetId)).map(({ schoolId, sheetId, card, broughtIn }) => ({ schoolId, sheetId, card, broughtIn: broughtIn === true })),
  ].sort(newestFirst);
}

/** Three terms a year for the whole of school, and room for schools changed on the way. */
export const MAX_KEPT = 40;

/** Copies of `live` added to those already kept. A card kept before is replaced by the school's latest. */
export function keepCopies(kept: readonly KeptCard[], live: readonly Omit<MyCard, "broughtIn">[], keptAt: string): KeptCard[] {
  const fresh = live.map(({ schoolId, sheetId, card }) => ({ schoolId, sheetId, card, keptAt }));
  const ids = new Set(fresh.map((c) => c.sheetId));
  return [...kept.filter((k) => !ids.has(k.sheetId)), ...fresh].sort(newestFirst).slice(0, MAX_KEPT);
}

/** Published cards as terms, beside those the student typed in. Newest card first in, so a class taken twice shows the later year. */
export function cardTerms(cards: readonly MyCard[]): SchoolTerm[] {
  const seen = new Set<string>();
  return cards.flatMap(({ sheetId, card }) => {
    const key = `${card.level}|${card.term}`;
    if (card.term > 2 || seen.has(key)) return [];
    seen.add(key);
    return [{ id: sheetId, classLevel: card.level, term: (card.term + 1) as 1 | 2 | 3, results: card.subjects.map((s) => ({ name: s.name, score: s.total, ...(s.subjectId ? { subjectId: s.subjectId } : {}) })) }];
  });
}

export const sameTerm = (a: Pick<SchoolTerm, "classLevel" | "term">, b: Pick<SchoolTerm, "classLevel" | "term">) => a.classLevel === b.classLevel && a.term === b.term;

/** Where the school has published a term, its card stands for that term and what the student typed is set aside. */
export function withSchoolTerms(typed: readonly SchoolTerm[], school: readonly SchoolTerm[]): SchoolTerm[] {
  return [...school, ...typed.filter((t) => !school.some((s) => sameTerm(s, t)))];
}

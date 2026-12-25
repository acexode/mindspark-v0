import "server-only";
import { getCountry } from "@/lib/content/countries";
import { exactTotals } from "@/lib/domain/school-results/cards";
import type { ReportCard, ResultSheet } from "@/lib/domain/school-results/types";
import type { EarlierTerm } from "@/lib/domain/school-results/work-out";
import type { School } from "@/lib/domain/schools/types";
import type { SchoolRepo } from "@/lib/server/schools/repo";

export const isLastTerm = (school: Pick<School, "country">, term: number): boolean => term > 0 && term === getCountry(school.country).terms.length - 1;

/**
 * Cards published for these students in one term, wherever in the school they were then. Their own class first; only
 * someone missing there (they changed arm in the middle of the year) is looked for in the other classes of that level.
 */
export async function cardsIn(repo: SchoolRepo, when: Pick<ResultSheet, "year" | "term">, classId: string, studentIds: readonly string[]): Promise<Map<string, { sheetId: string; card: ReportCard }>> {
  const found = new Map<string, { sheetId: string; card: ReportCard }>();
  const [sheets, classes] = await Promise.all([repo.sheets(when), repo.classes()]);
  const levelOf = (id: string) => classes.find((c) => c.id === id)?.level;
  const published = sheets.filter((s) => s.status === "published" && levelOf(s.classId) === levelOf(classId)).sort((a, b) => Number(b.classId === classId) - Number(a.classId === classId));
  for (const sheet of published) {
    const missing = new Set(studentIds.filter((id) => !found.has(id)));
    if (missing.size === 0) break;
    for (const { studentId, card } of await repo.cards(sheet.id)) if (card && missing.has(studentId)) found.set(studentId, { sheetId: sheet.id, card });
  }
  return found;
}

/** Whether a sheet's cards show the terms before it: always in the last term, and from the second if the school asks. */
export const showsEarlier = (school: Pick<School, "country">, sheet: Pick<ResultSheet, "term" | "scheme">): boolean => isLastTerm(school, sheet.term) || (sheet.term > 0 && sheet.scheme.earlierTerms === true);

/** The terms before this one, oldest first. Undefined when nothing was published in them: there is nothing to average then. */
export async function earlierTerms(repo: SchoolRepo, sheet: Pick<ResultSheet, "year" | "term" | "classId">, studentIds: readonly string[]): Promise<EarlierTerm[] | undefined> {
  const terms: EarlierTerm[] = [];
  for (let term = 0; term < sheet.term; term += 1) {
    const cards = await cardsIn(repo, { year: sheet.year, term }, sheet.classId, studentIds);
    terms.push(new Map([...cards].map(([id, { card }]) => [id, exactTotals(card)])));
  }
  return terms.some((t) => t.size > 0) ? terms : undefined;
}

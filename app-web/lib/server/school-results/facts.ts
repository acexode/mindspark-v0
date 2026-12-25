import "server-only";
import { getCountry } from "@/lib/content/countries";
import { subjectProgress, type SubjectProgress } from "@/lib/domain/school-results/progress";
import type { CardRow, Marks, ReportCard, ResultSheet, ScoreRow } from "@/lib/domain/school-results/types";
import { takesSubject, workOut, type StudentResult, type SubjectName } from "@/lib/domain/school-results/work-out";
import type { School, SchoolClass, SchoolStudent, Staff, Teaching } from "@/lib/domain/schools/types";
import type { SchoolRepo } from "@/lib/server/schools/repo";

/** Everything known about one class's results for a term. Read inside the transaction by whatever changes them. */
export interface SheetFacts {
  sheet: ResultSheet;
  /** The class list now, by name. */
  students: SchoolStudent[];
  /** In the school's own order: what the class takes, and anything else somebody has a mark in. */
  subjects: SubjectName[];
  progress: SubjectProgress[];
  /** Student -> subject -> marks. */
  marks: Map<string, Record<string, Marks>>;
  rows: Map<string, CardRow>;
  staff: Staff[];
  teaching: Teaching[];
}

interface Raw {
  students: SchoolStudent[];
  scores: ScoreRow[];
  teaching: Teaching[];
  staff: Staff[];
  cards: CardRow[];
}

export async function sheetFacts(repo: SchoolRepo, school: Pick<School, "subjects">, sheet: ResultSheet): Promise<SheetFacts> {
  const [students, scores, teaching, staff, cards] = await Promise.all([repo.students({ classId: sheet.classId }), repo.scores({ sheetIds: [sheet.id] }), repo.teaching({ classId: sheet.classId }), repo.staff({ left: true }), repo.cards(sheet.id)]);
  return factsFrom(school, sheet, { students, scores, teaching, staff, cards });
}

/** The same for many classes at once, in a handful of queries. Comments are read only while they still matter. */
export async function manyFacts(repo: SchoolRepo, school: Pick<School, "subjects">, sheets: readonly ResultSheet[]): Promise<SheetFacts[]> {
  if (sheets.length === 0) return [];
  const live = sheets.filter((s) => s.status !== "published");
  const [students, scores, teaching, staff, cards] = await Promise.all([repo.students(), repo.scores({ sheetIds: sheets.map((s) => s.id) }), repo.teaching(), repo.staff({ left: true }), Promise.all(live.map((s) => repo.cards(s.id)))]);
  return sheets.map((sheet) =>
    factsFrom(school, sheet, {
      students: students.filter((s) => s.classId === sheet.classId),
      scores: scores.filter((s) => s.sheetId === sheet.id),
      teaching: teaching.filter((t) => t.classId === sheet.classId),
      staff,
      cards: cards[live.indexOf(sheet)] ?? [],
    }),
  );
}

function factsFrom(school: Pick<School, "subjects">, sheet: ResultSheet, { students, scores, teaching, staff, cards }: Raw): SheetFacts {
  const marks = new Map<string, Record<string, Marks>>();
  for (const s of scores) marks.set(s.studentId, { ...marks.get(s.studentId), [s.subjectKey]: s.marks });
  const listed = new Set(students.map((s) => s.id));
  const used = new Set([...teaching.map((t) => t.subjectKey), ...scores.filter((s) => listed.has(s.studentId) && takesSubject(s.marks, sheet.scheme.parts)).map((s) => s.subjectKey)]);
  const subjects = school.subjects.filter((s) => used.has(s.key)).map(({ key, name, subjectId }): SubjectName => ({ key, name, ...(subjectId ? { subjectId } : {}) }));
  const nameOf = (id: string | null | undefined) => staff.find((s) => s.id === id)?.name ?? null;
  const progress = subjects.map(({ key, name }) => {
    const handed = sheet.handedIn[key];
    return subjectProgress({ key, name, teacher: nameOf(teaching.find((t) => t.subjectKey === key)?.staffId) }, students, (id) => marks.get(id)?.[key], sheet.scheme, handed ? { at: handed.at, by: nameOf(handed.by) ?? "" } : null);
  });
  return { sheet, students, subjects, progress, marks, rows: new Map(cards.map((c) => [c.studentId, c])), staff, teaching };
}

/** Results as they stand, before anything is published. */
export const standing = ({ sheet, subjects, students, marks }: SheetFacts, earlier?: Parameters<typeof workOut>[0]["earlier"]): Map<string, StudentResult> =>
  workOut({ scheme: sheet.scheme, subjects, students: students.map((s) => ({ id: s.id, marks: marks.get(s.id) ?? {} })), earlier });

export const cardsOf = (facts: Pick<SheetFacts, "rows">): Map<string, ReportCard> => new Map([...facts.rows].flatMap(([id, row]) => (row.card ? [[id, row.card] as const] : [])));

export const termName = (school: Pick<School, "country">, term: number): string => getCountry(school.country).terms[term] ?? "";
/** "First term, 2026/2027". */
export const termWords = (school: Pick<School, "country">, sheet: Pick<ResultSheet, "term" | "year">): string => `${termName(school, sheet.term)}, ${sheet.year}`;

/** The class teacher's name today: who signs the comment. */
export const signs = (klass: Pick<SchoolClass, "classTeacherId">, staff: readonly Staff[]): string | null => staff.find((s) => s.id === klass.classTeacherId)?.name ?? null;

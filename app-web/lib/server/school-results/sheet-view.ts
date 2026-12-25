import "server-only";
import { getCountry } from "@/lib/content/countries";
import { hasComment, leftOff, stageOf, type Stage, type SubjectProgress } from "@/lib/domain/school-results/progress";
import type { CardNotes, GradeBand, Marks, ResultScheme } from "@/lib/domain/school-results/types";
import { missingParts, type StudentResult } from "@/lib/domain/school-results/work-out";
import { dayIn, placeWords } from "@/lib/domain/school-results/words";
import { maySee } from "@/lib/domain/schools/sight";
import type { SheetPass } from "./access";
import { cardsOf, sheetFacts, standing, termWords, type SheetFacts } from "./facts";
import { closedBecause } from "./marks";
import { notReadyBecause, termDates } from "./publish";

/** One class's results as its class teacher and the administrators see them. */
export interface StudentLine {
  id: string;
  name: string;
  cells: Record<string, { total: number; grade: string }>;
  average: number | null;
  position?: number;
  corrected: boolean;
  notes: CardNotes;
}
export interface SheetView {
  sheetId: string;
  className: string;
  term: string;
  stage: Stage;
  progress: SubjectProgress[];
  subjects: Array<{ key: string; name: string }>;
  students: StudentLine[];
  /** Students with a mark in anything: the class size on the cards. */
  marked: number;
  places: boolean;
  ratings: ResultScheme["ratings"];
  ratingGroups: ResultScheme["ratingGroups"];
  bands: GradeBand[];
  /** Why it can't be approved yet. */
  waitingFor: string | null;
  leaveOff: Array<{ key: string; name: string }>;
  noComment: number;
  noResult: string[];
  nextTermStarts: string | null;
  approved: { on: string; by: string | null } | null;
  publishedOn: string | null;
  noAttendance: string | null;
}

export async function sheetView(pass: SheetPass): Promise<SheetView> {
  const { school, repo, sheet } = pass;
  const facts = await sheetFacts(repo, school, sheet);
  const day = dayIn(getCountry(school.country).timeZone);
  const published = sheet.status === "published";
  const students = published ? fromCards(facts) : fromMarks(facts);
  return {
    sheetId: sheet.id,
    className: pass.className,
    term: termWords(school, sheet),
    stage: stageOf(sheet, facts.progress),
    progress: facts.progress,
    subjects: facts.subjects.map(({ key, name }) => ({ key, name })),
    students,
    marked: students.filter((s) => s.average !== null).length,
    places: sheet.scheme.positions,
    ratings: sheet.scheme.ratings,
    ratingGroups: sheet.scheme.ratingGroups,
    bands: sheet.scheme.bands,
    waitingFor: sheet.status === "open" ? notReadyBecause(facts) : null,
    leaveOff: leftOff(facts.progress).map(({ key, name }) => ({ key, name })),
    noComment: students.filter((s) => s.average !== null && !hasComment(s.notes)).length,
    noResult: students.filter((s) => s.average === null).map((s) => s.name),
    nextTermStarts: sheet.nextTermStarts,
    approved: sheet.approvedAt ? { on: day(sheet.approvedAt), by: facts.staff.find((s) => s.id === sheet.approvedBy)?.name ?? null } : null,
    publishedOn: sheet.publishedAt ? day(sheet.publishedAt) : null,
    noAttendance: termDates(pass, sheet) ? null : "The school's calendar is on another term now, so these cards won't show days present and absent.",
  };
}

const line = (s: { id: string; name: string }, notes: CardNotes, r: Pick<StudentResult, "average" | "position"> & { subjects: ReadonlyArray<{ key: string; total: number; grade: string }> } | undefined, corrected = false): StudentLine => ({
  id: s.id,
  name: s.name,
  cells: Object.fromEntries((r?.subjects ?? []).map((c) => [c.key, { total: c.total, grade: c.grade }])),
  average: r?.average ?? null,
  ...(r?.position !== undefined ? { position: r.position } : {}),
  corrected,
  notes,
});

/** While marks are still coming in, a subject with a part missing is left out: counting the gap as 0 would only alarm people. */
function fromMarks(facts: SheetFacts): StudentLine[] {
  const { parts } = facts.sheet.scheme;
  const whole = new Map([...facts.marks].map(([id, subjects]) => [id, Object.fromEntries(Object.entries(subjects).filter(([, marks]) => missingParts(marks, parts).length === 0))]));
  const results = standing({ ...facts, marks: whole });
  return facts.students.map((s) => line(s, facts.rows.get(s.id)?.notes ?? {}, results.get(s.id)));
}
/** Once published, what the cards say: also for somebody who has left the class since. */
const fromCards = (facts: SheetFacts): StudentLine[] =>
  [...cardsOf(facts)].map(([id, card]) => line({ id, name: card.student.name }, facts.rows.get(id)?.notes ?? {}, card, card.corrections.length > 0)).sort((a, b) => a.name.localeCompare(b.name, "en"));

/** For writing comments: a student's marks beside the box. The head's comment goes only to an administrator's page. */
export const notesStudents = (view: SheetView, mode: "class" | "head") =>
  view.students.map((s) => ({
    id: s.id,
    name: s.name,
    average: s.average,
    place: s.position ? `${placeWords(s.position)} of ${view.marked}` : null,
    subjects: view.subjects.flatMap(({ key, name }) => (s.cells[key] ? [{ name, ...s.cells[key] }] : [])),
    notes: { ...(s.notes.ratings ? { ratings: s.notes.ratings } : {}), ...(s.notes.teacherComment ? { teacherComment: s.notes.teacherComment } : {}), ...(mode === "head" && s.notes.headComment ? { headComment: s.notes.headComment } : {}) },
  }));

/** One subject's marks, for typing. Null when the school or the class has no such subject. */
export async function marksView(pass: SheetPass, subjectKey: string) {
  const { school, repo, sheet, viewer, klass } = pass;
  const [scores, students, teaching] = await Promise.all([repo.scores({ sheetIds: [sheet.id], subjectKey }), repo.students({ classId: klass.id }), repo.teaching({ classId: klass.id })]);
  const subject = school.subjects.find((s) => s.key === subjectKey);
  if (!subject || (scores.length === 0 && !teaching.some((t) => t.subjectKey === subjectKey))) return null;
  const handed = sheet.handedIn[subjectKey];
  return {
    subject: subject.name,
    term: termWords(school, sheet),
    parts: sheet.scheme.parts,
    bands: sheet.scheme.bands,
    lines: students.map((s) => ({ id: s.id, name: s.name, admissionNo: s.admissionNo })),
    marks: Object.fromEntries(scores.map((s) => [s.studentId, s.marks])) as Record<string, Marks>,
    closed: closedBecause(sheet, subjectKey),
    handedIn: handed ? dayIn(getCountry(school.country).timeZone)(handed.at) : null,
    canGiveBack: sheet.status === "open" && Boolean(handed) && maySee(viewer, "results", { classId: klass.id }),
    canUseTests: Boolean(subject.subjectId) && maySee(viewer, "tests", { classId: klass.id, subjectKey }),
  };
}

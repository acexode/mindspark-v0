import "server-only";
import { getCountry } from "@/lib/content/countries";
import { todayIn } from "@/lib/domain/schools/calendar";
import type { Attention } from "@/lib/domain/schools/attention";
import { hasComment, stageOf, type Stage, type SubjectProgress } from "@/lib/domain/school-results/progress";
import { schemeFor, uncovered } from "@/lib/domain/school-results/scheme";
import { resultsTodo } from "@/lib/domain/school-results/todo";
import type { ResultSheet } from "@/lib/domain/school-results/types";
import { viewerOf } from "@/lib/server/school-lists/access";
import { schoolAccess, type SchoolPass } from "@/lib/server/schools/access";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";
import { namedClasses } from "@/lib/server/schools/view";
import { manyFacts, termName, termWords, type SheetFacts } from "./facts";
import { closedBecause } from "./marks";
import { currentSheets, notReady, type NotReady } from "./sheets";

/** What the lists of results are drawn from: how far each class has got. Counts and names, and never a mark. */
export interface ClassResults {
  classId: string;
  className: string;
  classTeacher: string | null;
  /** Null when no way of marking covers the class, or the term was over before anyone opened it. */
  sheetId: string | null;
  students: number;
  subjects: number;
  handedIn: number;
  comments: number;
  stage: Stage;
  publishedAt: string | null;
}

const lineOf = (c: { id: string; name: string; classTeacher: string | null }, f: SheetFacts | undefined, students: number): ClassResults => ({
  classId: c.id,
  className: c.name,
  classTeacher: c.classTeacher,
  sheetId: f?.sheet.id ?? null,
  students,
  subjects: f?.progress.length ?? 0,
  handedIn: f?.progress.filter((p) => p.handedIn).length ?? 0,
  comments: f ? f.students.filter((s) => hasComment(f.rows.get(s.id)?.notes)).length : 0,
  stage: f ? stageOf(f.sheet, f.progress) : "empty",
  publishedAt: f?.sheet.publishedAt ?? null,
});

async function linesFor(pass: SchoolPass, sheets: ResultSheet[]): Promise<ClassResults[]> {
  const [classes, staff, students, facts] = await Promise.all([namedClasses(pass.school, pass.repo), pass.repo.staff(), pass.repo.students(), manyFacts(pass.repo, pass.school, sheets)]);
  return classes.map((c) => lineOf({ ...c, classTeacher: staff.find((s) => s.id === c.classTeacherId)?.name ?? null }, facts.find((f) => f.sheet.classId === c.id), students.filter((s) => s.classId === c.id).length));
}

export interface SchoolResults {
  notReady: NotReady | null;
  /** The term being looked at, and the others there are results for. */
  term: { year: string; term: number; words: string; now: boolean } | null;
  others: Array<{ year: string; term: number; words: string }>;
  classes: ClassResults[];
}

/** Every class's results for a term: this one, or an earlier one the school has sheets for. */
export async function schoolResults(pass: SchoolPass, asked?: { year: string; term: number }): Promise<SchoolResults> {
  const { school, repo } = pass;
  const now = school.calendar;
  const all = await repo.sheets();
  const same = (a: { year: string; term: number }, b: { year: string; term: number }) => a.year === b.year && a.term === b.term;
  const when = asked && all.some((s) => same(s, asked)) ? asked : now;
  const stop = notReady(pass);
  if (!when || (stop && (!asked || !all.some((s) => same(s, when))))) return { notReady: stop ?? "no-calendar", term: null, others: [], classes: [] };
  const isNow = Boolean(now && same(when, now));
  const sheets = isNow ? await currentSheets(pass, await repo.classes()) : all.filter((s) => same(s, when));
  const terms = [...new Map([...all, ...(now ? [now] : [])].map((s) => [`${s.year} ${s.term}`, { year: s.year, term: s.term, words: termWords(school, s) }])).values()].sort((a, b) => b.year.localeCompare(a.year) || b.term - a.term);
  return { notReady: null, term: { year: when.year, term: when.term, words: termWords(school, when), now: isNow }, others: terms.filter((t) => !same(t, when)), classes: await linesFor(pass, sheets) };
}

/** Lines for "Needs doing" on the school's home. */
export async function resultsAttention(pass: SchoolPass, now = Date.now()): Promise<Attention[]> {
  const { school, repo } = pass;
  if (school.status !== "approved" || !school.calendar) return [];
  const country = getCountry(school.country);
  const { year, term, endsOn } = school.calendar;
  const [sheets, students, classes] = await Promise.all([repo.sheets({ year, term }), repo.students(), namedClasses(school, repo)]);
  const lines = await linesFor(pass, sheets);
  const missing = uncovered(school.schemes, classes.filter((c) => students.some((s) => s.classId === c.id)).map((c) => c.level));
  return resultsTodo({
    students: students.length,
    schemes: school.schemes.length,
    uncovered: country.classes.filter((l) => missing.includes(l.id)).map((l) => l.name),
    term: { name: termName(school, term), endsOn },
    today: todayIn(country.timeZone, now),
    classes: lines.flatMap((l) => (l.sheetId ? [{ name: l.className, stage: l.stage, out: l.subjects - l.handedIn, sheetId: l.sheetId }] : [])),
  });
}

/* ------------------------------------------------ a teacher's own */

export interface SubjectToMark extends SubjectProgress {
  sheetId: string;
  className: string;
  students: number;
  /** Not to be typed in just now, and why. */
  closed: string | null;
  published: boolean;
}
export interface TeacherResults {
  schoolId: string;
  school: string;
  notReady: NotReady | null;
  term: string;
  marks: SubjectToMark[];
  /** Classes they are the class teacher of. */
  own: ClassResults[];
  /** Subjects of an earlier term that were never handed in. */
  late: Array<SubjectToMark & { term: string }>;
}

/** Everything one teacher has to do about results, school by school. Opens this term's sheet for each class of theirs. */
export async function teacherResults(adultId: string): Promise<TeacherResults[]> {
  if (!schoolsAvailable()) return [];
  const places = (await workplacesOf(adultId)).filter((w) => w.school.status === "approved");
  const found = await Promise.all(places.map(({ school }) => forTeacher(school.id)));
  return found.filter((t): t is TeacherResults => t !== null);
}

async function forTeacher(schoolId: string): Promise<TeacherResults | null> {
  const pass = await schoolAccess(schoolId);
  if (!pass.ok) return null;
  const { school, repo, staff } = pass;
  const viewer = await viewerOf(pass);
  const teaching = viewer.teaching.filter((t) => t.staffId === staff.id);
  const own = viewer.classes.filter((c) => c.classTeacherId === staff.id);
  if (teaching.length === 0 && own.length === 0) return null;
  const mine = viewer.classes.filter((c) => own.includes(c) || teaching.some((t) => t.classId === c.id));
  const stop = notReady(pass);
  const current = stop ? [] : await currentSheets(pass, mine);
  const old = (await repo.sheets()).filter((s) => s.status === "open" && mine.some((c) => c.id === s.classId) && !current.some((x) => x.id === s.id));
  const [facts, lines, classes] = await Promise.all([manyFacts(repo, school, [...current, ...old]), linesFor(pass, current), namedClasses(school, repo)]);
  const subjects = (sheets: ResultSheet[]) =>
    classes.flatMap((c) =>
      facts
        .filter((f) => f.sheet.classId === c.id && sheets.includes(f.sheet))
        .flatMap((f) =>
          f.progress
            .filter((p) => teaching.some((t) => t.classId === c.id && t.subjectKey === p.key))
            .map((p) => ({ ...p, sheetId: f.sheet.id, className: c.name, students: f.students.length, closed: closedBecause(f.sheet, p.key), published: f.sheet.status === "published", term: termWords(school, f.sheet) })),
        ),
    );
  return {
    schoolId,
    school: school.name,
    notReady: stop ?? (current.length === 0 && mine.every((c) => !schemeFor(school.schemes, c.level)) ? "no-scheme" : null),
    term: school.calendar ? termWords(school, school.calendar) : "",
    marks: subjects(current),
    own: lines.filter((l) => own.some((c) => c.id === l.classId)),
    late: subjects(old).filter((s) => !s.handedIn && s.taking > 0),
  };
}

import "server-only";
import { getCountry } from "@/lib/content/countries";
import { filterSubjectForClass } from "@/lib/content/class-visibility";
import { getMisconception, getSubject } from "@/lib/content/loader";
import type { ClassRoom } from "@/lib/domain/classes/types";
import { groupPatterns, readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import { classTopics, MIN_STUDENTS, patternCounts, studentTopics, withoutNames, type ClassTopic, type ClassTopicNamed, type Learner, type StudentTopics, type TopicOf } from "@/lib/domain/school-lists/learning";
import { maySee } from "@/lib/domain/schools/sight";
import type { SchoolClass, SchoolStudent } from "@/lib/domain/schools/types";
import { classOverview } from "@/lib/server/classes/results";
import { classRepo } from "@/lib/server/classes/store";
import { examPrepEligible } from "@/lib/server/exams/access";
import { readProfileById } from "@/lib/server/profile/store";
import { ssceSection, utmeSection } from "@/lib/server/report/view";
import { schoolAccess } from "@/lib/server/schools/access";
import { localDate } from "@/lib/domain/student/activity";
import { nameOfClass, viewerOf, type ListPass } from "./access";
import { masteryOf, patternsOf } from "./facts";

/**
 * What staff see of how a class is learning. Every function asks `maySee` for each part and names each field it passes on.
 * Only students who agreed are counted; the rest are a number, never a name beside a figure.
 */
export const sharing = (students: readonly SchoolStudent[]) => students.filter((s): s is SchoolStudent & { profileId: string } => Boolean(s.profileId && s.agreedAt && !s.leftAt));

export function topicsFor(subjectId: string, level: string): TopicOf[] {
  const subject = getSubject(subjectId);
  if (!subject) return [];
  return [...filterSubjectForClass(subject, level).topics].sort((a, b) => a.order - b.order).map((t) => ({ id: t.id, name: t.name, subtopicIds: t.subtopics.map((s) => s.id) }));
}

export const learnersOf = async (students: ReadonlyArray<SchoolStudent & { profileId: string }>): Promise<Learner[]> => {
  const mastery = await masteryOf(students.map((s) => s.profileId));
  return students.map((s) => ({ id: s.id, name: s.name, mastery: mastery.get(s.profileId) ?? {} }));
};

/* ------------------------------------------------ a subject teacher, their subject only */

export interface SubjectView {
  subject: string;
  topics: ClassTopicNamed[];
  students: StudentTopics[];
  /** Null when this person may not see them. */
  patterns: Array<{ name: string; students: number }> | null;
  onList: number;
  sharing: number;
}

/** The Topics part of a school's test class. Null for a class with no school, or someone who may not see it. */
export async function subjectView(room: ClassRoom): Promise<SubjectView | null> {
  if (!room.schoolId || !room.schoolClassId) return null;
  const pass = await schoolAccess(room.schoolId);
  if (!pass.ok) return null;
  const [viewer, teaching] = await Promise.all([viewerOf(pass), pass.repo.teaching({ classId: room.schoolClassId })]);
  const row = teaching.find((t) => t.roomId === room.id);
  const klass = viewer.classes.find((c) => c.id === room.schoolClassId);
  const subject = pass.school.subjects.find((s) => s.key === row?.subjectKey);
  if (!row || !klass || !subject?.subjectId) return null;
  const target = { classId: klass.id, subjectKey: row.subjectKey };
  // Each student by name is the subject teacher's to see; a class teacher has the class's figures on their own page.
  if (!maySee(viewer, "topics", target) || !maySee(viewer, "patterns", target)) return null;

  const onList = await pass.repo.students({ classId: klass.id });
  const agreed = sharing(onList);
  const topics = topicsFor(subject.subjectId, klass.level);
  const learners = await learnersOf(agreed);
  const own = `${subject.subjectId}.mc.`;
  const held = [...(await patternsOf(agreed.map((s) => s.profileId))).values()].map((map) => groupPatterns(readMisconceptionMap(map)).confirmed.filter((id) => id.startsWith(own)));
  return {
    subject: subject.name,
    topics: classTopics(topics, learners),
    students: studentTopics(topics, learners),
    patterns: patternCounts(held, (id) => getMisconception(id)?.name ?? null),
    onList: onList.length,
    sharing: agreed.length,
  };
}

/* ------------------------------------------------ one class in every subject */

export interface SubjectFigures {
  key: string;
  subject: string;
  teacher: string | null;
  topics: ClassTopic[];
  /** The average over the topics that have a figure, or null. */
  score: number | null;
  tests: { given: number; average: number | null };
}

async function figuresFor(pass: ListPass, klass: SchoolClass, learners: readonly Learner[]) {
  const [teaching, staff] = await Promise.all([pass.repo.teaching({ classId: klass.id }), pass.repo.staff()]);
  /** Profile id -> subject key -> average. */
  const marks = new Map<string, Map<string, number>>();
  const subjects = await Promise.all(
    teaching.map(async (t): Promise<SubjectFigures | null> => {
      const subject = pass.school.subjects.find((s) => s.key === t.subjectKey);
      if (!subject) return null;
      const topics = subject.subjectId ? withoutNames(classTopics(topicsFor(subject.subjectId, klass.level), learners)) : [];
      const scores = topics.flatMap((x) => x.score ?? []);
      const room = t.roomId ? await classRepo().getClass(t.roomId) : null;
      const overview = room ? await classOverview(room) : null;
      const members = room ? await classRepo().membersOf([room.id]) : [];
      for (const r of overview?.rows ?? []) {
        const who = members.find((m) => m.id === r.memberId)?.profileId;
        if (who && r.average !== null) marks.set(who, new Map(marks.get(who)).set(t.subjectKey, r.average));
      }
      const averages = overview?.tests.map((x) => x.average) ?? [];
      return {
        key: subject.key,
        subject: subject.name,
        teacher: staff.find((s) => s.id === t.staffId)?.name ?? null,
        topics,
        score: scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
        tests: { given: averages.length, average: averages.length > 0 ? Math.round(averages.reduce((a, b) => a + b, 0) / averages.length) : null },
      };
    }),
  );
  return { subjects: subjects.filter((s) => s !== null).sort((a, b) => a.subject.localeCompare(b.subject)), marks };
}

export interface Readiness {
  id: string;
  name: string;
  /** The likely score out of `outOf`, or null with too few answers. */
  entrance: { low: number; high: number; outOf: number } | null;
  /** Subjects with enough answers, and how many of them are at a credit or better now. */
  final: { subjects: number; credits: number } | null;
}

/** The exam classes only, and only students who have started. Read one by one: the same sums as the student's own pages. */
export async function readinessOf(klass: SchoolClass, students: ReadonlyArray<SchoolStudent & { profileId: string }>): Promise<Readiness[] | null> {
  if (!examPrepEligible({ educationLevel: "secondary", classLevel: klass.level })) return null;
  return Promise.all(
    students.map(async (s): Promise<Readiness> => {
      const profile = await readProfileById(s.profileId);
      const utme = profile && utmeSection(profile, localDate());
      const graded = (profile && ssceSection(profile)?.subjects.filter((x) => x.enough)) || [];
      return {
        id: s.id,
        name: s.name,
        entrance: utme?.enough ? { low: utme.low, high: utme.high, outOf: utme.outOf } : null,
        final: graded.length > 0 ? { subjects: graded.length, credits: graded.filter((x) => x.credit).length } : null,
      };
    }),
  );
}

export interface ClassTeacherView {
  className: string;
  onList: number;
  sharing: number;
  subjects: SubjectFigures[];
  /** Each student's average in the class tests, subject by subject. */
  marks: Array<{ name: string; averages: Array<number | null> }>;
  readiness: Readiness[] | null;
}

/** For the class teacher: the class in every subject, each student's tests and exam readiness. No student's topics, and no patterns. */
export async function classTeacherView(pass: ListPass, klass: SchoolClass): Promise<ClassTeacherView | null> {
  const target = { classId: klass.id };
  if (!maySee(pass.viewer, "topics", target) || !maySee(pass.viewer, "tests", target) || !maySee(pass.viewer, "exams", target)) return null;
  const onList = await pass.repo.students({ classId: klass.id });
  const agreed = sharing(onList);
  const { subjects, marks } = await figuresFor(pass, klass, await learnersOf(agreed));
  return {
    className: nameOfClass(getCountry(pass.school.country), klass),
    onList: onList.length,
    sharing: agreed.length,
    subjects,
    marks: agreed.map((s) => ({ name: s.name, averages: subjects.map((x) => marks.get(s.profileId)?.get(x.key) ?? null) })),
    readiness: await readinessOf(klass, agreed),
  };
}

export interface ClassTotals {
  className: string;
  onList: number;
  sharing: number;
  subjects: SubjectFigures[];
  readiness: ReadyTotals | null;
}

export interface ReadyTotals {
  entrance: { students: number; average: number; outOf: number } | null;
  final: { students: number; fiveCredits: number } | null;
}
/** A class's readiness as numbers, each from at least MIN_STUDENTS students. */
export function readinessTotals(ready: readonly Readiness[]): ReadyTotals {
  const entrance = ready.flatMap((r) => r.entrance ?? []);
  const final = ready.flatMap((r) => r.final ?? []);
  const enough = (list: readonly unknown[]) => list.length >= MIN_STUDENTS;
  return {
    entrance: enough(entrance) ? { students: entrance.length, average: Math.round(entrance.reduce((n, e) => n + (e.low + e.high) / 2, 0) / entrance.length), outOf: Math.max(...entrance.map((e) => e.outOf)) } : null,
    final: enough(final) ? { students: final.length, fiveCredits: final.filter((f) => f.credits >= 5).length } : null,
  };
}

/** For an administrator: one class as totals. No name, and no figure from fewer than MIN_STUDENTS students. */
export async function classTotals(pass: ListPass, klass: SchoolClass): Promise<ClassTotals | null> {
  if (!maySee(pass.viewer, "whole-school")) return null;
  const onList = await pass.repo.students({ classId: klass.id });
  const agreed = sharing(onList);
  const { subjects, marks } = await figuresFor(pass, klass, await learnersOf(agreed));
  const sat = (key: string) => [...marks.values()].filter((m) => m.has(key)).length;
  const ready = await readinessOf(klass, agreed);
  return {
    className: nameOfClass(getCountry(pass.school.country), klass),
    onList: onList.length,
    sharing: agreed.length,
    subjects: subjects.map((s) => ({ ...s, tests: { given: s.tests.given, average: sat(s.key) >= MIN_STUDENTS ? s.tests.average : null } })),
    readiness: ready && readinessTotals(ready),
  };
}

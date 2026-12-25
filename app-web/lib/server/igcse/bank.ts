import "server-only";
import { getIgcseContent, igcseSubjects } from "@/lib/content/igcse";
import type { IgcsePaper, IgcseSubject, IgcseSyllabus } from "@/lib/content/igcse-schema";
import { getContentIndex, idSlug } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";
import { marksOf, type PaperQuestion } from "@/lib/content/paper-question-schema";
import type { PoolQuestion } from "@/lib/domain/igcse/build-paper";
import { homeSection, sectionOfCode } from "@/lib/domain/igcse/coverage";

/** One subject's exam: its papers, its syllabus and every written question we have for it. */
export interface IgcseCourse {
  subject: IgcseSubject;
  slug: string;
  syllabus: IgcseSyllabus;
  /** Syllabus code ("E2.5") to section id. */
  codes: Map<string, string>;
  questions: PaperQuestion[];
}

export function igcseCourse(subjectId: string): IgcseCourse | null {
  const subject = igcseSubjects().find((s) => s.subjectId === subjectId);
  const syllabus = getIgcseContent().syllabi.get(subjectId);
  if (!subject || !syllabus) return null;
  const index = getContentIndex();
  const lessons = index.subjectById.get(subjectId)?.topics.flatMap((t) => t.subtopics) ?? [];
  return { subject, slug: idSlug(subjectId), syllabus, codes: sectionOfCode(syllabus), questions: lessons.flatMap((s) => index.paperQuestionsBySubtopicId.get(s.id) ?? []) };
}

/** The subject a page is about: `?subject=` when it names one, otherwise the first the student could take. */
export function courseFor(slug?: string): IgcseCourse | null {
  const subjects = igcseSubjects();
  const subject = subjects.find((s) => idSlug(s.subjectId) === slug) ?? subjects[0];
  return subject ? igcseCourse(subject.subjectId) : null;
}

export const paperOf = (course: IgcseCourse, paperId: string): IgcsePaper | undefined => course.subject.papers.find((p) => p.id === paperId);

/** Questions by id, in the order given; one taken out of the content since is left out. */
export function questionsById(ids: readonly string[]): PaperQuestion[] {
  const { paperQuestionById } = getContentIndex();
  return ids.flatMap((id) => paperQuestionById.get(id) ?? []);
}

export function poolOf(course: IgcseCourse): PoolQuestion[] {
  return course.questions.map((q) => {
    const sections: Record<string, number> = {};
    for (const part of q.parts) {
      const id = course.codes.get(part.tests[0]!);
      if (id) sections[id] = (sections[id] ?? 0) + part.marks;
    }
    return { id: q.id, subtopicId: q.subtopicId, marks: marksOf(q), difficulty: q.difficulty, calculator: q.calculator, sections };
  });
}

/** The questions practised under a section, or under one line of the syllabus. */
export function practicePool(course: IgcseCourse, sectionId: string, lineId?: string): PaperQuestion[] {
  const code = lineId ? course.syllabus.sections.flatMap((s) => s.lines).find((l) => l.id === lineId)?.code : undefined;
  return course.questions.filter((q) => (code ? q.parts.some((p) => p.tests.includes(code)) : homeSection(q, course.codes) === sectionId));
}

export interface LessonLink {
  name: string;
  href: string;
}

/** The lesson a question comes from. */
export function lessonFor(question: Pick<PaperQuestion, "subtopicId">): LessonLink | null {
  const path = getContentIndex().subtopicById.get(question.subtopicId);
  return path ? { name: path.subtopic.name, href: learnHref(path.subject, path.topic, path.subtopic) } : null;
}

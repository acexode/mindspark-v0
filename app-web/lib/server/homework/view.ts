import "server-only";
import { getQuestionById, getQuestions, getSubtopic, getWorkedExample } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";
import { toPublicQuestion, type PublicQuestion } from "@/lib/content/schema";
import { idSlug } from "@/lib/content/loader";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { getRecord } from "@/lib/domain/mastery/mastery";
import { checkableFor } from "@/lib/domain/homework/review";
import { toPublicItem, type HomeworkSession, type PublicHomeworkItem, type PublicHomeworkSession } from "@/lib/domain/homework/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { subtopicView, type SubtopicView } from "./catalogue";

/**
 * What the homework page shows for a session, built on the server: the public session (no private answers), each
 * question's subtopic, its bank questions in their public shape, and the examples its Teach me turns used.
 */
export type ExampleCard =
  | { kind: "worked"; id: string; title: string; problem: string; steps: Array<{ math: string; why: string }>; answer: string; href: string | null }
  | { kind: "bank"; id: string; stem: string; answerLabel: string; explanation: string };

export interface ItemView {
  item: PublicHomeworkItem;
  subtopic: SubtopicView | null;
  alternatives: SubtopicView[];
  check: PublicQuestion[];
  practice: PublicQuestion[];
  /** The step checker can follow this question; its line 0 in LaTeX. */
  mathsStart: string | null;
  examples: Record<string, ExampleCard>;
  /** Mastery of the mapped subtopic, for the "check first" line. */
  mastery: { score: number; answered: number } | null;
  /** How many reviewed bank questions the subtopic has, to say why practice is short. */
  bankSize: number;
}

export interface SessionView {
  session: PublicHomeworkSession;
  items: ItemView[];
}

function exampleCard(kind: "worked" | "bank", id: string): ExampleCard | null {
  if (kind === "worked") {
    const example = getWorkedExample(id);
    const found = example ? getSubtopic(id.replace(/\.we\d{2}$/, "")) : null;
    if (!example) return null;
    return {
      kind,
      id,
      title: example.title,
      problem: example.problem,
      steps: example.steps.map((s) => ({ math: s.math, why: s.why })),
      answer: example.answer,
      href: found ? `${learnHref(found.subject, found.topic, found.subtopic)}/examples/${idSlug(id)}` : null,
    };
  }
  const question = getQuestionById(id);
  if (!question) return null;
  return { kind, id, stem: question.stem, answerLabel: gradeAnswer(question, {}).correctAnswerLabel, explanation: question.explanation };
}

function publicQuestions(ids: readonly string[] | undefined): PublicQuestion[] {
  return (ids ?? []).map((id) => getQuestionById(id)).flatMap((q) => (q ? [toPublicQuestion(q)] : []));
}

export function buildSessionView(session: HomeworkSession, profile: Pick<StudentProfile, "mastery">): SessionView {
  const items = session.items.map((item): ItemView => {
    const subtopicId = item.mapping?.subtopicId;
    const examples: Record<string, ExampleCard> = {};
    for (const turn of item.turns) {
      if (!turn.example || examples[turn.example.id]) continue;
      const card = exampleCard(turn.example.kind, turn.example.id);
      if (card) examples[card.id] = card;
    }
    const record = subtopicId ? getRecord(profile.mastery, subtopicId) : null;
    return {
      item: toPublicItem(item),
      subtopic: subtopicId ? subtopicView(subtopicId) : null,
      alternatives: (item.mapping?.alternatives ?? []).map(subtopicView).filter((v): v is SubtopicView => v !== null),
      check: publicQuestions(item.check?.questionIds),
      practice: publicQuestions(item.practice?.questionIds),
      mathsStart: checkableFor(item.text)?.start ?? null,
      examples,
      mastery: record ? { score: record.score, answered: record.evidenceCount } : null,
      bankSize: subtopicId ? getQuestions(subtopicId).filter((q) => q.provenance.reviewStatus === "published").length : 0,
    };
  });
  return { session: { ...session, items: items.map((i) => i.item) }, items };
}

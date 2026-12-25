import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { PaperExam } from "@/features/igcse/components/paper-exam";
import { toPublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { questionsById } from "@/lib/server/igcse/bank";
import { openPaper } from "@/lib/server/igcse/open-paper";
import { GRACE_MS } from "@/lib/server/igcse/paper-store";

export const metadata = { title: "IGCSE paper — Mindspark" };

export default async function IgcsePaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, course, paper, profile } = await openPaper(id);
  const timed = session.kind === "timed";
  if (session.schemeOpenedAt) redirect(`/igcse/paper/${id}/print` as Route);
  if (session.submittedAt || (timed && Date.now() > Date.parse(session.deadline) + GRACE_MS)) redirect(`/igcse/paper/${id}/review` as Route);
  const questions = questionsById(session.questionIds).map(toPublicPaperQuestion);
  if (questions.length === 0) notFound();
  return (
    <PaperExam
      id={id}
      title={paper.name}
      subject={course.subject.displayName}
      candidate={profile.preferredName}
      questions={questions}
      outOf={session.outOf}
      calculator={paper.calculator}
      notice={session.short && timed ? `This paper has ${session.outOf} marks, not ${paper.marks}, because we don't have enough questions yet. The time is shortened to match.` : undefined}
      help={{ rules: [...course.subject.rules, ...paper.rules], formulas: course.subject.formulas }}
      clock={timed ? { deadline: session.deadline, serverNow: new Date().toISOString() } : null}
      initialAnswers={session.answers}
      initialFlagged={session.flagged}
    />
  );
}

import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OpenScheme } from "@/features/igcse/components/open-scheme";
import { PrintPaper } from "@/features/igcse/components/print-paper";
import { PrintScheme } from "@/features/igcse/components/print-scheme";
import { PrintButton } from "@/features/revision/components/print-button";
import { toPublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { questionsById } from "@/lib/server/igcse/bank";
import { openPaper } from "@/lib/server/igcse/open-paper";

export const metadata = { title: "Print an IGCSE paper — Mindspark" };

export default async function IgcsePrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  const [{ id }, { show }] = await Promise.all([params, searchParams]);
  const { session, course, paper } = await openPaper(id);
  // A paper being sat against the clock stays on the exam screen.
  if (session.kind === "timed" && !session.submittedAt) redirect(`/igcse/paper/${id}` as Route);
  const mayMark = Boolean(session.submittedAt || session.schemeOpenedAt);
  const scheme = mayMark && show === "scheme";
  const questions = questionsById(session.questionIds);
  const title = `${course.subject.displayName} ${course.subject.code}, ${paper.name}, ${session.outOf} marks`;
  return (
    <div className="page ig-print-page">
      <div className="ig-print-bar no-print">
        <Link href={"/igcse" as Route}>IGCSE papers</Link>
        <h1>{paper.name}, to print</h1>
        <p>
          {mayMark
            ? "The paper and its mark scheme print separately, each on its own pages."
            : "Print it on A4 and give yourself the full time. When you have finished, type in your answers to have them marked and kept, or open the mark scheme and mark it by hand."}
        </p>
        <div className="ig-actions">
          <PrintButton label={scheme ? "Print the mark scheme" : "Print the paper"} />
          {mayMark ? (
            <Link className="btn btn--ghost" href={`/igcse/paper/${id}/print${scheme ? "" : "?show=scheme"}` as Route}>
              {scheme ? "Show the paper" : "Show the mark scheme"}
            </Link>
          ) : (
            <>
              <Link className="btn btn--secondary" href={`/igcse/paper/${id}` as Route}>
                Type in my answers
              </Link>
              <OpenScheme id={id} />
            </>
          )}
          {session.submittedAt && (
            <Link className="btn btn--ghost" href={`/igcse/paper/${id}/review` as Route}>
              Back to my marks
            </Link>
          )}
        </div>
      </div>
      {scheme ? <PrintScheme title={title} questions={questions} /> : <PrintPaper subject={course.subject} paper={paper} questions={questions.map(toPublicPaperQuestion)} outOf={session.outOf} minutes={session.minutes} short={session.short} />}
    </div>
  );
}

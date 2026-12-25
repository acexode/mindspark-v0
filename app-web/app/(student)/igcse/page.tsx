import { redirect } from "next/navigation";
import { CoverageTable } from "@/features/igcse/components/coverage-table";
import { IgcseGate } from "@/features/igcse/components/igcse-gate";
import { NextCard } from "@/features/igcse/components/next-card";
import { PastPapers } from "@/features/igcse/components/past-papers";
import { lengthOf } from "@/features/igcse/components/print-paper";
import { StartPaper } from "@/features/igcse/components/start-paper";
import { igcseAccess } from "@/lib/server/igcse/access";
import { courseFor } from "@/lib/server/igcse/bank";
import { hubView } from "@/lib/server/igcse/view";

export const metadata = { title: "IGCSE papers — Mindspark" };

export default async function IgcsePage({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  const access = await igcseAccess();
  if (!access.ok) {
    if (access.reason === "no-account") return <IgcseGate />;
    redirect("/home");
  }
  const course = courseFor((await searchParams).subject);
  if (!course) redirect("/home");
  const { subject } = course;
  const { next, sections, papers, running } = await hubView(access.profileId, access.profile, course);

  return (
    <div className="page ig-hub">
      <header className="ig-head">
        <h1>IGCSE {subject.displayName} papers</h1>
        <p>
          Practice for Cambridge IGCSE {subject.displayName} {subject.code}, {subject.tier}.
        </p>
      </header>

      <NextCard next={next} subject={subject} />

      <section className="ig-section" aria-labelledby="ig-papers">
        <h2 id="ig-papers">The two papers</h2>
        <div className="ig-papers">
          {subject.papers.map((paper) => (
            <article key={paper.id}>
              <h3>{paper.name}</h3>
              <p className="ig-papers__kind">{paper.calculator ? "With a calculator" : "Without a calculator"}</p>
              <p>
                {lengthOf(paper.minutes)}, {paper.marks} marks, {paper.share === 0.5 ? "half" : `${Math.round(paper.share * 100)}%`} of your result. Short questions first, longer ones later; you answer all of them.
              </p>
              <div className="ig-actions">
                {next.kind !== "nothing" && !running && <StartPaper subjectId={subject.subjectId} paperId={paper.id} kind="timed" label="Sit it on screen" />}
                {next.kind !== "nothing" && <StartPaper subjectId={subject.subjectId} paperId={paper.id} kind="print" label="Print it" variant="ghost" />}
              </div>
            </article>
          ))}
        </div>
        <p className="ig-note">On screen, the clock starts as soon as the paper opens. On paper is closest to the real exam: print it, write on it, then type in your answers or use the mark scheme.</p>
      </section>

      <section className="ig-section" aria-labelledby="ig-syllabus">
        <h2 id="ig-syllabus">Practise by part of the syllabus</h2>
        <CoverageTable sections={sections} />
        <p className="ig-note">Marks are from the last time you did each question, in practice or in a paper.</p>
      </section>

      {papers.length > 0 && (
        <section className="ig-section" aria-labelledby="ig-past">
          <h2 id="ig-past">Your papers</h2>
          <PastPapers papers={papers} />
          <p className="ig-note">{subject.gradeNote}</p>
        </section>
      )}

      <p className="ig-note ig-hub__foot">The questions are written by Mindspark in the style of the exam. They are not from real papers, and Cambridge has not checked or approved them.</p>
    </div>
  );
}

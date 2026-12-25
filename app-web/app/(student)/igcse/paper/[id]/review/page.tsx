import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MarkOnOpen } from "@/features/igcse/components/mark-on-open";
import { Review } from "@/features/igcse/components/review";
import { openPaper } from "@/lib/server/igcse/open-paper";
import { GRACE_MS } from "@/lib/server/igcse/paper-store";
import { reviewView } from "@/lib/server/igcse/view";

export const metadata = { title: "IGCSE paper marks — Mindspark" };

export default async function IgcseReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, course, paper } = await openPaper(id);
  if (!session.submittedAt) {
    // Still running, or printed and waiting for its answers: nothing to show yet.
    if (session.kind === "print" || Date.now() <= Date.parse(session.deadline) + GRACE_MS) redirect(`/igcse/paper/${id}` as Route);
    return <MarkOnOpen id={id} />;
  }
  return (
    <div className="page ig-review-page">
      <header className="ig-head">
        <Link href={"/igcse" as Route}>IGCSE papers</Link>
        <h1>{paper.name}, marked</h1>
        <p>
          {course.subject.gradeNote} <Link href={`/igcse/paper/${id}/print` as Route}>Print this paper</Link>
        </p>
      </header>
      <Review id={id} view={reviewView(session, course)} sectionNames={Object.fromEntries(course.syllabus.sections.map((s) => [s.id, s.name]))} />
    </div>
  );
}

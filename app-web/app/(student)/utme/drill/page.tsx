import { notFound, redirect } from "next/navigation";
import { TimedDrill } from "@/features/exam-coach/components/timed-drill";
import { finishUtmeDrill, openUtmeDrill } from "@/features/exam-coach/server/drill-actions";
import { answerPractice } from "@/features/utme/server/practice-actions";
import { drillPace } from "@/lib/domain/exam-analytics/drill";
import { utmeAccess } from "@/lib/server/utme/access";
import { subjectMeta } from "@/lib/server/utme/service";

export const metadata = { title: "Timed drill — Mindspark" };

/** The UTME allows about 40 seconds a question. */
const EXAM_PACE = 40;

export default async function UtmeDrillPage({ searchParams }: { searchParams: Promise<{ subject?: string; pace?: string }> }) {
  const { subject, pace } = await searchParams;
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const meta = (access.profile.utme?.subjectIds ?? []).map(subjectMeta).find((s) => s.slug === subject);
  if (!meta) notFound();

  return (
    <section className="page utme">
      <TimedDrill subjectId={meta.subjectId} subjectName={meta.name} accent={meta.accent} pace={drillPace(pace, EXAM_PACE)} open={openUtmeDrill} grade={answerPractice} finish={finishUtmeDrill} backHref="/utme" backLabel="Back to UTME" />
    </section>
  );
}

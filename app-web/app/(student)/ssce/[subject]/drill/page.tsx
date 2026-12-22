import { notFound, redirect } from "next/navigation";
import { TimedDrill } from "@/features/exam-coach/components/timed-drill";
import { finishSsceDrill, openSsceDrill } from "@/features/exam-coach/server/drill-actions";
import { answerObjective } from "@/features/ssce/server/practice-actions";
import { drillPace } from "@/lib/domain/exam-analytics/drill";
import { ssceAccess } from "@/lib/server/ssce/access";
import { subjectFromSlug } from "@/lib/server/ssce/service";

export const metadata = { title: "Timed drill — Mindspark" };

export default async function SsceDrillPage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ pace?: string }> }) {
  const [{ subject: slug }, { pace }] = await Promise.all([params, searchParams]);
  const access = await ssceAccess();
  if (!access.ok) redirect("/ssce");
  const meta = subjectFromSlug(slug);
  if (!meta) notFound();
  const { objective } = meta.exam;

  return (
    <section className="page utme">
      <TimedDrill
        subjectId={meta.subjectId}
        subjectName={meta.name}
        accent={meta.accent}
        pace={drillPace(pace, (objective.minutes * 60) / objective.questionCount)}
        open={openSsceDrill}
        grade={answerObjective}
        finish={finishSsceDrill}
        backHref={`/ssce/${meta.slug}`}
        backLabel={`Back to ${meta.name}`}
      />
    </section>
  );
}

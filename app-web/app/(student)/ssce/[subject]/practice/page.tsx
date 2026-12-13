import { notFound, redirect } from "next/navigation";
import { getSsceContent } from "@/lib/content/ssce";
import { ObjectiveRunner } from "@/features/ssce/components/objective-runner";
import { ssceAccess } from "@/lib/server/ssce/access";
import { subjectFromSlug } from "@/lib/server/ssce/service";

export const metadata = { title: "Objective practice — Mindspark" };

export default async function SscePracticePage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ line?: string }> }) {
  const [{ subject: slug }, { line }] = await Promise.all([params, searchParams]);
  const access = await ssceAccess();
  if (!access.ok) redirect("/ssce");
  const meta = subjectFromSlug(slug);
  if (!meta) notFound();
  const entry = line ? getSsceContent().lineById.get(line) : undefined;
  const lineId = entry?.subjectId === meta.subjectId ? line : undefined;
  const { objective } = meta.exam;

  return (
    <section className="page utme">
      <ObjectiveRunner
        key={lineId ?? "mixed"}
        subjectId={meta.subjectId}
        subjectName={meta.name}
        accent={meta.accent}
        slug={meta.slug}
        lineId={lineId}
        lineTitle={lineId ? entry?.line.title : undefined}
        pace={Math.round((objective.minutes * 60) / objective.questionCount)}
      />
    </section>
  );
}

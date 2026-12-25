import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PracticeRunner } from "@/features/igcse/components/practice-runner";
import { igcseAccess } from "@/lib/server/igcse/access";
import { courseFor } from "@/lib/server/igcse/bank";
import { practiceView } from "@/lib/server/igcse/view";

export const metadata = { title: "IGCSE practice — Mindspark" };

type Search = { subject?: string; section?: string; line?: string; not?: string; n?: string };

export default async function IgcsePracticePage({ searchParams }: { searchParams: Promise<Search> }) {
  const [access, search] = await Promise.all([igcseAccess(), searchParams]);
  if (!access.ok) redirect("/igcse");
  const course = courseFor(search.subject);
  if (!course) redirect("/igcse");
  const section = course.syllabus.sections.find((s) => s.id === search.section);
  const line = section?.lines.find((l) => l.id === search.line);
  const view = practiceView(access.profile, course, section?.id ?? null, line?.id, search.not);
  if (!view) redirect("/igcse");

  const home = section ?? course.syllabus.sections.find((s) => s.lines.some((l) => l.subtopicIds.includes(view.question.subtopicId)));
  const turn = Number.parseInt(search.n ?? "0", 10) || 0;
  const next = new URLSearchParams({ ...(search.subject && { subject: search.subject }), ...(home && { section: home.id }), ...(line && { line: line.id }), not: view.question.id, n: String(turn + 1) });
  return (
    <div className="page ig-practice-page">
      <header className="ig-head">
        <Link href={"/igcse" as Route}>IGCSE papers</Link>
        <h1>{line?.title ?? home?.name ?? "Practice"}</h1>
      </header>
      {/* A new question is a new address, so it starts afresh; a save that redraws the page does not. */}
      <PracticeRunner key={`${search.section}/${search.line}/${search.not}/${turn}`} view={view} nextHref={`/igcse/practice?${next}`} help={{ rules: [...course.subject.rules, ...(course.subject.papers.find((p) => p.calculator === (view.question.calculator !== "no"))?.rules ?? [])], formulas: course.subject.formulas }} />
    </div>
  );
}

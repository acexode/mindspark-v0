import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { idSlug } from "@/lib/content/loader";
import { resolvePath } from "@/lib/content/navigation";
import { toPublicProblem } from "@/lib/domain/maths-workspace/problems";
import { problemsForSubject, resolveProblem, workspaceHref } from "@/lib/server/maths-workspace/problems";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { Workspace } from "@/features/maths-workspace/components/workspace";

export const metadata: Metadata = { title: "Step by step" };

type Params = Promise<{ subject: string; topic: string; subtopic: string; question: string }>;

export default async function WorkspacePage({ params, searchParams }: { params: Params; searchParams: Promise<{ from?: string }> }) {
  const slugs = await params;
  const { from } = await searchParams;
  const profile = await readProfileOrDefault();
  const { subject, topic, subtopic } = resolvePath(slugs.subject, slugs.topic, slugs.subtopic);
  if (!subject || !topic || !subtopic || subject.level !== profile.educationLevel) notFound();

  const problem = resolveProblem(`q:${subtopic.id}.${slugs.question}`);
  if (!problem) notFound();

  // The next problem in this topic, then in the subject, so a student can keep going.
  const all = problemsForSubject(subject.id);
  const here = all.findIndex((p) => p.ref === problem.ref);
  const next = all.slice(here + 1).find((p) => p.subtopicId?.startsWith(`${topic.id}.`)) ?? all[here + 1] ?? null;
  const nextHref = next?.questionId ? workspaceHref(next.questionId) : null;

  const fromPractice = from === "practice";
  const backHref = fromPractice
    ? `/practice/${slugs.subject}/${slugs.topic}?subtopic=${idSlug(subtopic.id)}`
    : `/workspace/${slugs.subject}?topic=${slugs.topic}`;
  const backLabel = fromPractice ? "Back to practice" : "All problems";

  return (
    <div className="page mw-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <header className="mw-head">
        <div className="mw-head__text">
          <p className="mw-head__eyebrow">
            <span>Step by step</span>
            <span aria-hidden>·</span>
            <span>{subject.name}</span>
            <span aria-hidden>·</span>
            <span>{topic.name}</span>
          </p>
          <h1>{subtopic.name}</h1>
          <p className="mw-head__lead">Solve it one line at a time. Each line is checked as you write it, so you find a slip where it happens.</p>
        </div>
        <Link className="btn btn--ghost" href={backHref as Route}>
          <ArrowLeft size={18} aria-hidden /> {backLabel}
        </Link>
      </header>

      <Workspace
        key={problem.ref}
        problem={toPublicProblem(problem)}
        graded={Boolean(problem.questionId)}
        backHref={backHref}
        backLabel={backLabel}
        nextHref={nextHref && fromPractice ? `${nextHref}?from=practice` : nextHref}
      />
    </div>
  );
}

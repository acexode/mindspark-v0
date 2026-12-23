import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { idSlug } from "@/lib/content/loader";
import { resolvePath } from "@/lib/content/navigation";
import { toPublicProblem } from "@/lib/domain/maths-workspace/problems";
import { visibleSubtopicIds } from "@/lib/content/class-visibility";
import { problemsForSubject, resolveProblem, workspaceHref } from "@/lib/server/maths-workspace/problems";
import { readDraft } from "@/lib/server/maths-workspace/drafts";
import { currentSessionId, readProfileOrDefault } from "@/lib/server/profile/store";
import { Workspace } from "@/features/maths-workspace/components/workspace";

export const metadata: Metadata = { title: "Step by step" };

type Params = Promise<{ subject: string; topic: string; subtopic: string; question: string }>;

export default async function WorkspacePage({ params, searchParams }: { params: Params; searchParams: Promise<{ from?: string }> }) {
  const slugs = await params;
  const { from } = await searchParams;
  const profile = await readProfileOrDefault();
  const { subject, topic, subtopic } = resolvePath(slugs.subject, slugs.topic, slugs.subtopic);
  if (!subject || !topic || !subtopic || subject.level !== profile.educationLevel) notFound();

  // A bank question (q007) is graded; a worked example (we01), worked without looking, is not.
  const isExample = /^we\d+$/.test(slugs.question);
  const problem = resolveProblem(`${isExample ? "ex" : "q"}:${subtopic.id}.${slugs.question}`);
  if (!problem) notFound();
  const savedLines = await readDraft(await currentSessionId(), problem.ref);

  // The next problem in this topic, then in the subject, so a student can keep going.
  const visible = visibleSubtopicIds(subject, profile.classLevel);
  const all = problemsForSubject(subject.id).filter((p) => p.ref === problem.ref || visible.has(p.subtopicId ?? ""));
  const here = all.findIndex((p) => p.ref === problem.ref);
  const next = all.slice(here + 1).find((p) => p.subtopicId?.startsWith(`${topic.id}.`)) ?? all[here + 1] ?? null;
  const nextHref = isExample ? null : next?.questionId ? workspaceHref(next.questionId) : null;

  const fromPractice = from === "practice";
  const backHref = isExample
    ? `/learn/${slugs.subject}/${slugs.topic}/${slugs.subtopic}/examples/${slugs.question}`
    : fromPractice
      ? `/practice/${slugs.subject}/${slugs.topic}?subtopic=${idSlug(subtopic.id)}`
      : `/workspace/${slugs.subject}?topic=${slugs.topic}`;
  const backLabel = isExample ? "Back to the example" : fromPractice ? "Back to practice" : "All problems";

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
          <p className="mw-head__lead">
            {isExample
              ? "The worked example, now on your own. Solve it one line at a time without looking back; each line is checked as you write it."
              : "Work it out one line at a time. Each line is checked as you write it, so you find a slip where it happens."}
          </p>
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
        initialLines={savedLines}
      />
    </div>
  );
}

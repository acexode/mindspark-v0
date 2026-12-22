import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { visibleSubtopicIds } from "@/lib/content/class-visibility";
import { idSlug, resolveSubjectSlug } from "@/lib/content/loader";
import { problemsForSubject } from "@/lib/server/maths-workspace/problems";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { ProblemList, type ProblemGroup } from "@/features/maths-workspace/components/problem-list";

export const metadata: Metadata = { title: "Step by step" };

export default async function WorkspaceListPage({
  params,
  searchParams,
}: {
  params: Promise<{ subject: string }>;
  searchParams: Promise<{ topic?: string }>;
}) {
  const { subject: subjectSlug } = await params;
  const { topic: topicSlug } = await searchParams;
  const profile = await readProfileOrDefault();
  const subject = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!subject) notFound();
  const visible = visibleSubtopicIds(subject, profile.classLevel);
  const problems = problemsForSubject(subject.id).filter((p) => visible.has(p.subtopicId ?? ""));
  if (problems.length === 0) notFound();

  const answered = new Set(Object.values(profile.answeredQuestionIds ?? {}).flat());
  const groups: ProblemGroup[] = [];
  for (const topic of subject.topics) {
    const inTopic = problems.filter((p) => p.subtopicId?.startsWith(`${topic.id}.`));
    if (inTopic.length === 0) continue;
    groups.push({
      topicSlug: idSlug(topic.id),
      topicName: topic.name,
      subtopics: topic.subtopics
        .map((subtopic) => ({
          name: subtopic.name,
          problems: inTopic
            .filter((p) => p.subtopicId === subtopic.id)
            .map((p) => ({
              ref: p.ref,
              start: p.start,
              kind: p.kind,
              goal: p.goal,
              done: answered.has(p.questionId ?? ""),
              href: `/workspace/${subjectSlug}/${idSlug(topic.id)}/${idSlug(subtopic.id)}/${idSlug(p.questionId ?? "")}`,
            })),
        }))
        .filter((s) => s.problems.length > 0),
    });
  }
  const shown = topicSlug ? groups.filter((g) => g.topicSlug === topicSlug) : groups;

  return (
    <section className="page mw-list-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <header className="page-header">
        <div>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/library">Library</Link>
            <span aria-hidden>/</span>
            <Link href={`/library/${subjectSlug}` as Route}>{subject.name}</Link>
            <span aria-hidden>/</span>
            <span>Step by step</span>
          </nav>
          <h1>Work it out step by step</h1>
          <p>
            Solve a question one line at a time. Every line is checked against the one before it, so a slip shows up on the line where it
            happened, with a hint if you want one. Finishing a question counts as answering it in practice.
          </p>
        </div>
      </header>

      <nav className="mw-topics" aria-label="Topics">
        <Link className="mw-topic" href={`/workspace/${subjectSlug}` as Route} aria-current={!topicSlug ? "page" : undefined}>
          All topics <span>{problems.length}</span>
        </Link>
        {groups.map((group) => (
          <Link
            key={group.topicSlug}
            className="mw-topic"
            href={`/workspace/${subjectSlug}?topic=${group.topicSlug}` as Route}
            aria-current={topicSlug === group.topicSlug ? "page" : undefined}
          >
            {group.topicName} <span>{group.subtopics.reduce((n, s) => n + s.problems.length, 0)}</span>
          </Link>
        ))}
      </nav>

      {shown.length > 0 ? (
        <ProblemList groups={shown} />
      ) : (
        <p className="mw-empty">
          This topic has no questions that can be worked line by line yet.{" "}
          <Link href={`/workspace/${subjectSlug}` as Route}>See every topic</Link>
        </p>
      )}
    </section>
  );
}

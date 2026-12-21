import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { getQuestions, idSlug } from "@/lib/content/loader";
import { MAX_ANSWER_CHARS, MIN_WORDS } from "@/lib/domain/teach-back/result";
import { toView } from "@/lib/domain/teach-back/view";
import { currentSessionId, readProfileOrDefault } from "@/lib/server/profile/store";
import { lastAttempt } from "@/lib/server/teach-back/attempts";
import { teachBackContext } from "@/lib/server/teach-back/context";
import { resolveLessonScope } from "@/features/skills/server/lesson-scope";
import { TeachBackWorkspace } from "@/features/teach-back/components/teach-back-workspace";

export const metadata: Metadata = { title: "Teach Me Back" };

type Params = Promise<{ subject: string; topic: string; subtopic: string }>;

export default async function TeachBackPage({ params }: { params: Params }) {
  const slugs = await params;
  const profile = await readProfileOrDefault();
  const scope = resolveLessonScope(profile, slugs);
  if (!scope?.lesson) notFound();
  if (scope.locked) redirect(scope.lessonHref as Route); // the lesson page explains what to finish first

  const ctx = await teachBackContext(scope.subtopic.id, profile);
  if (!ctx) notFound();

  const attempt = await lastAttempt(await currentSessionId(), scope.subtopic.id);
  const last = attempt ? toView(ctx.spec, attempt, profile.teachBack?.[scope.subtopic.id]) : null;
  const maths = scope.lesson.blocks.some((b) => b.type === "math" || b.type === "worked_example") || scope.subject.id.endsWith("mathematics");
  const practiceHref = getQuestions(scope.subtopic.id).length > 0 ? `/practice/${slugs.subject}/${slugs.topic}?subtopic=${idSlug(scope.subtopic.id)}` : null;

  return (
    <div className="page tb-page" style={{ ["--accent" as string]: scope.subject.accentColor }}>
      <header className="tb-head">
        <div className="tb-head__text">
          <p className="tb-head__eyebrow">
            <span>Teach Me Back</span>
            <span aria-hidden>·</span>
            <span>{scope.subject.name}</span>
            <span aria-hidden>·</span>
            <span>{scope.topic.name}</span>
          </p>
          <h1>{scope.subtopic.name}</h1>
          <p className="tb-head__lead">Explaining something in your own words is the surest way to find out what you know. Take your time; there is no clock and no mark.</p>
        </div>
        <Link className="btn btn--ghost" href={scope.lessonHref as Route}>
          <ArrowLeft size={18} aria-hidden /> Back to lesson
        </Link>
      </header>

      <TeachBackWorkspace
        subtopicId={scope.subtopic.id}
        subtopicName={scope.subtopic.name}
        prompt={ctx.spec.prompt}
        pointCount={ctx.spec.points.length}
        maths={maths}
        minWords={MIN_WORDS}
        maxChars={MAX_ANSWER_CHARS}
        last={last}
        lessonHref={scope.lessonHref}
        practiceHref={practiceHref}
      />
    </div>
  );
}

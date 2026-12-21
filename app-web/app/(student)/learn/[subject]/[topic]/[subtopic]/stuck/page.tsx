import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Lifebuoy } from "@phosphor-icons/react/dist/ssr";
import { getQuestions, idSlug } from "@/lib/content/loader";
import { ROOT_CAUSE_DEPTH, WEAK_BELOW } from "@/lib/domain/knowledge-graph/root-causes";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { chainFor, stuckSummary, whyStuck } from "@/lib/server/knowledge-graph/service";
import { resolveLessonScope } from "@/features/skills/server/lesson-scope";
import { RootCauseCard } from "@/features/knowledge-graph/components/root-cause-card";

export const metadata: Metadata = { title: "Why am I stuck?" };

type Params = Promise<{ subject: string; topic: string; subtopic: string }>;

/** Why am I stuck? Looks back through what a subtopic builds on for a weaker or untested ancestor. */
export default async function StuckPage({ params }: { params: Params }) {
  const slugs = await params;
  const profile = await readProfileOrDefault();
  const scope = resolveLessonScope(profile, slugs);
  if (!scope) notFound();

  const { subtopic, subject, topic } = scope;
  const { record, parents, courseOrder } = stuckSummary(profile, subtopic.id);
  const causes = whyStuck(profile, subtopic.id);
  const practiceHref = getQuestions(subtopic.id).length > 0 ? `/practice/${slugs.subject}/${slugs.topic}?subtopic=${idSlug(subtopic.id)}` : null;
  const looked = courseOrder ? "the units before it in course order" : "what it builds on";

  return (
    <div className="page stuck" style={{ ["--accent" as string]: subject.accentColor }}>
      <header className="stuck-head">
        <div>
          <p className="stuck-head__eyebrow">
            <span>Why am I stuck?</span>
            <span aria-hidden>·</span>
            <span>{subject.name}</span>
            <span aria-hidden>·</span>
            <span>{topic.name}</span>
          </p>
          <h1>{subtopic.name}</h1>
          <p className="stuck-head__lead">
            {record.evidenceCount > 0
              ? `Your mastery here is ${record.score}% after ${record.evidenceCount} answer${record.evidenceCount === 1 ? "" : "s"}. `
              : "You have not answered questions here yet. "}
            Often the trouble is something earlier. We looked back through {looked}, up to {ROOT_CAUSE_DEPTH} steps, for anything weaker.
          </p>
        </div>
        <Link className="btn btn--ghost" href={(scope.lesson ? scope.lessonHref : scope.topicHref) as Route}>
          <ArrowLeft size={18} aria-hidden /> Back to {scope.lesson ? "the lesson" : topic.name}
        </Link>
      </header>

      {causes.length > 0 ? (
        <div className="stuck-causes">
          {causes.map((cause, i) => (
            <RootCauseCard
              key={cause.subtopicId}
              cause={cause}
              kicker={i === 0 ? "Start here" : "Also worth a look"}
              chain={chainFor(profile, cause)}
              primary={i === 0}
            />
          ))}
        </div>
      ) : (
        <article className="root-card is-clear">
          <Lifebuoy size={28} weight="duotone" aria-hidden />
          <h2>Nothing earlier looks weak.</h2>
          <p className="root-card__why">
            {parents === 0
              ? `${subtopic.name} does not build on anything we have listed, so the gap is most likely in ${subtopic.name} itself.`
              : `Everything ${subtopic.name} builds on is at ${WEAK_BELOW}% or better, or you have already worked through it. The gap is most likely in ${subtopic.name} itself.`}{" "}
            Go back over the lesson slowly, then try a few questions with hints, or ask the tutor to explain it another way.
          </p>
          <div className="root-card__actions">
            {scope.lesson && (
              <Link className="primary-action" href={scope.lessonHref as Route}>
                Go over the lesson
              </Link>
            )}
            {practiceHref && (
              <Link className="secondary-action" href={practiceHref as Route}>
                Practise {subtopic.name}
              </Link>
            )}
            <Link className="secondary-action" href={`/tutor?subtopic=${encodeURIComponent(subtopic.id)}` as Route}>
              Ask the tutor
            </Link>
          </div>
        </article>
      )}

      <p className="stuck-foot">These are suggestions. You can carry on with {subtopic.name} whenever you like.</p>
    </div>
  );
}

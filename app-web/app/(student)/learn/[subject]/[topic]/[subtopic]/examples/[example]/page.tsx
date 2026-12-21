import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, PencilLine } from "@phosphor-icons/react/dist/ssr";
import { getQuestions, getWorkedExamples, idSlug } from "@/lib/content/loader";
import { toPublicExample } from "@/lib/content/examples-schema";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { tryItYourselfFor } from "@/lib/server/maths-workspace/problems";
import { resolveLessonScope } from "@/features/skills/server/lesson-scope";
import { Walkthrough } from "@/features/worked-examples/components/walkthrough";
import { DIFFICULTY_LABEL } from "@/features/worked-examples/components/examples-section";
import { MathText } from "@/components/ui/math-text";

export const metadata: Metadata = { title: "Worked example" };

type Params = Promise<{ subject: string; topic: string; subtopic: string; example: string }>;

/** One worked example on its own page, so the topic page, the lesson and the tutor can link straight to it. */
export default async function WorkedExamplePage({ params }: { params: Params }) {
  const slugs = await params;
  const profile = await readProfileOrDefault();
  const scope = resolveLessonScope(profile, slugs);
  if (!scope) notFound();
  if (scope.locked) redirect(scope.lessonHref as Route); // the lesson page explains what to finish first

  const examples = getWorkedExamples(scope.subtopic.id);
  const index = examples.findIndex((e) => idSlug(e.id) === slugs.example);
  if (index < 0) notFound();
  const example = examples[index];
  const next = examples[index + 1] ?? null;
  const exampleHref = (id: string) => `${scope.lessonHref}/examples/${idSlug(id)}`;
  const tryIt = tryItYourselfFor(example.id);
  const practiceHref = getQuestions(scope.subtopic.id).length > 0 ? `/practice/${slugs.subject}/${slugs.topic}?subtopic=${idSlug(scope.subtopic.id)}` : null;

  return (
    <div className="page we-page" style={{ ["--accent" as string]: scope.subject.accentColor }}>
      <header className="we-head">
        <div className="we-head__text">
          <p className="we-head__eyebrow">
            <span>Worked example {index + 1} of {examples.length}</span>
            <span aria-hidden>·</span>
            <span>{scope.subtopic.name}</span>
          </p>
          <h1>
            <MathText text={example.title} />
          </h1>
          <p className="we-head__meta">
            <span className={`we-chip is-${example.difficulty}`}>{DIFFICULTY_LABEL[example.difficulty]}</span>
            <span>{example.steps.length} steps, with the reason for each</span>
          </p>
        </div>
        <Link className="btn btn--ghost" href={(scope.lesson ? scope.lessonHref : scope.topicHref) as Route}>
          <ArrowLeft size={18} aria-hidden /> {scope.lesson ? "Back to lesson" : `Back to ${scope.topic.name}`}
        </Link>
      </header>

      <Walkthrough
        key={example.id}
        example={toPublicExample(example)}
        tryItYourself={
          tryIt ? (
            <Link className="btn btn--primary" href={tryIt.href as Route}>
              <PencilLine size={18} aria-hidden /> {tryIt.kind === "similar" ? "Try one like it" : "Try it yourself"}
            </Link>
          ) : null
        }
        nextLinks={
          <>
            {next ? (
              <Link className={`btn ${tryIt ? "btn--secondary" : "btn--primary"}`} href={exampleHref(next.id) as Route}>
                Next example <ArrowRight size={18} aria-hidden />
              </Link>
            ) : practiceHref ? (
              <Link className={`btn ${tryIt ? "btn--secondary" : "btn--primary"}`} href={practiceHref as Route}>
                Practise {scope.subtopic.name} <ArrowRight size={18} aria-hidden />
              </Link>
            ) : null}
            {scope.lesson && (
              <Link className="btn btn--secondary" href={`${scope.lessonHref}#worked-examples` as Route}>
                All examples in the lesson
              </Link>
            )}
          </>
        }
      />
    </div>
  );
}

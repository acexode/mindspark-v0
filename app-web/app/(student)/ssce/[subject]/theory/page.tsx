import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { constructionFor } from "@/lib/content/constructions";
import { getPassage } from "@/lib/content/loader";
import { minutesPerTheoryQuestion, nextTheoryQuestion, summariseTheory, theoryScore } from "@/lib/domain/ssce/theory";
import { TheoryWorkspace } from "@/features/ssce/components/theory-workspace";
import { aiMarkingAvailable } from "@/lib/server/ai/theory-marking";
import { ssceAccess } from "@/lib/server/ssce/access";
import { publicSsceQuestions, theoryPool } from "@/lib/server/ssce/bank";
import { ssceStateOf } from "@/lib/server/ssce/record";
import { subjectFromSlug } from "@/lib/server/ssce/service";

export const metadata = { title: "Theory practice — Mindspark" };

export default async function SsceTheoryPage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ q?: string }> }) {
  const [{ subject: slug }, { q }] = await Promise.all([params, searchParams]);
  const access = await ssceAccess();
  if (!access.ok) redirect("/ssce");
  const meta = subjectFromSlug(slug);
  if (!meta) notFound();

  const pool = theoryPool(meta.subjectId);
  const ids = pool.map((x) => x.id);
  const summary = summariseTheory(ssceStateOf(access.profile).theory, meta.subjectId);
  const currentId = q && ids.includes(q) ? q : nextTheoryQuestion(ids, summary);
  const question = pool.find((x) => x.id === currentId);
  if (!question) {
    return (
      <section className="page utme">
        <div className="card utme-card">
          <h1 className="heading-2">No theory questions for {meta.name} yet</h1>
          <Link className="btn btn--primary" href={`/ssce/${slug}`} style={{ alignSelf: "start" }}>
            Back to {meta.name}
          </Link>
        </div>
      </section>
    );
  }

  const [pub] = publicSsceQuestions([question.id]).questions;
  const previous = summary.latestByQuestion.get(question.id);
  const next = nextTheoryQuestion(ids, summary, question.id);
  const done = summary.attempted;

  return (
    <section className="page utme ssce">
      <header className="utme-head">
        <div>
          <span className="eyebrow">{meta.name} · theory</span>
          <h1>Answer as you would in the exam</h1>
        </div>
        <div className="utme-head__meta">
          <span className="utme-chip num">
            {done} of {ids.length} marked
          </span>
          {summary.average !== null && <span className="utme-chip num">Average {summary.average}%</span>}
          <Link className="utme-chip" href={`/ssce/${slug}`}>
            ← {meta.name}
          </Link>
        </div>
      </header>
      <TheoryWorkspace
        key={question.id}
        question={{ id: question.id, stem: pub.stem, media: pub.media, lineTitle: pub.lineTitle, board: question.examMeta.board }}
        passage={question.passageId ? getPassage(question.passageId) : null}
        construction={constructionFor(question) ?? null}
        marks={question.markingGuide?.length ?? 0}
        suggestedMinutes={minutesPerTheoryQuestion(meta.exam.theory.minutes, meta.exam.theory.sections)}
        aiAvailable={await aiMarkingAvailable()}
        accent={meta.accent}
        nextHref={`/ssce/${slug}/theory${next ? `?q=${encodeURIComponent(next)}` : ""}`}
        previous={previous ? { marks: theoryScore(previous).marks, at: previous.at } : null}
      />
    </section>
  );
}

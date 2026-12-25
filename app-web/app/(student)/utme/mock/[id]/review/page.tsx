import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getQuestionById } from "@/lib/content/loader";
import { getUtmeContent } from "@/lib/content/utme";
import { scorePaper } from "@/lib/domain/utme/scoring";
import { CoachPanel } from "@/features/exam-coach/components/coach-panel";
import { CoachSummary } from "@/features/exam-coach/components/coach-summary";
import { CoachTrend } from "@/features/exam-coach/components/coach-trend";
import { requestUtmeCoachSummary } from "@/features/exam-coach/server/summary-actions";
import { ReviewTabs } from "@/features/exam-coach/components/review-tabs";
import { AutoSubmit } from "@/features/utme/components/auto-submit";
import { ReviewQuestions, type ReviewItem } from "@/features/utme/components/review-questions";
import { ResultHeader } from "@/features/utme/components/result-header";
import { utmeAccess } from "@/lib/server/utme/access";
import { aiMarkingAvailable as onlineModelAvailable } from "@/lib/server/ai/theory-marking";
import { isCurrentSummary } from "@/lib/server/exams/coach-summary";
import { UTME_TREND_NOUN, utmeCoachTrend, utmeCoachView } from "@/lib/server/utme/coach";
import { getMock, GRACE_MS } from "@/lib/server/utme/mock-store";
import { subjectMeta } from "@/lib/server/utme/service";

export const metadata = { title: "Mock results — Mindspark" };

export default async function MockReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; tab?: string }> }) {
  const [{ id }, { show, tab }] = await Promise.all([params, searchParams]);
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const session = await getMock(access.profileId, id);
  if (!session) notFound();
  // Still running: back to the paper. Handing in from here would save it with no answers.
  if (!session.submittedAt && Date.now() <= Date.parse(session.deadline) + GRACE_MS) redirect(`/utme/mock/${id}`);
  if (!session.submittedAt || !session.marks) return <AutoSubmit id={id} />;

  const marks = session.marks;
  const correct = new Set(Object.keys(marks).filter((q) => marks[q]));
  const score = scorePaper(session.sections, correct, new Set(Object.keys(session.answers)));
  const state = access.profile.utme;
  const previous = state?.mocks.find((m) => m.kind === session.kind && m.at < session.submittedAt! && m.id !== session.id);
  const content = getUtmeContent();

  // Accuracy by syllabus line in this paper, weakest first: what to work on next.
  const byLine = new Map<string, { title: string; subjectId: string; right: number; total: number }>();
  const subjects = session.sections.map((section) => {
    const meta = subjectMeta(section.subjectId);
    const items: ReviewItem[] = section.questionIds.flatMap((qid, i) => {
      const q = getQuestionById(qid);
      if (!q) return [];
      const lineId = content.lineBySubtopicId.get(q.subtopicId);
      if (lineId) {
        const entry = byLine.get(lineId) ?? { title: content.lineById.get(lineId)?.line.title ?? lineId, subjectId: section.subjectId, right: 0, total: 0 };
        entry.total++;
        if (marks[qid]) entry.right++;
        byLine.set(lineId, entry);
      }
      const label = (optionId?: string) => q.options?.find((o) => o.id === optionId)?.text;
      return [
        {
          id: qid,
          number: i + 1,
          stem: q.stem,
          media: q.media,
          yours: label(session.answers[qid]) ?? null,
          correctAnswer: label(q.correctOptionId) ?? "",
          correct: marks[qid] ?? false,
          explanation: q.explanation,
          flagged: session.flagged.includes(qid),
        },
      ];
    });
    return { meta, items, score: score.perSubject[section.subjectId] };
  });

  const coach = utmeCoachView(session, access.profile);
  const onCoach = tab === "coach" && coach;
  const [trend, aiAvailable] = onCoach ? await Promise.all([utmeCoachTrend(access.profileId, session), onlineModelAvailable()]) : [null, false];
  const reviewHref = `/utme/mock/${id}/review`;

  const weakest = [...byLine.values()]
    .filter((l) => l.total >= 2)
    .sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total)
    .slice(0, 6);

  return (
    <section className="page utme">
      <ResultHeader
        kind={session.kind}
        submittedAt={session.submittedAt}
        startedAt={session.startedAt}
        deadline={session.deadline}
        total={score.total}
        maxTotal={session.sections.length * 100}
        answered={score.answered}
        questions={score.questions}
        previous={previous?.score ?? null}
        subjects={subjects.map((s) => ({ ...s.meta, score: s.score.score, correct: s.score.correct, of: s.score.total, target: state?.targets?.find((t) => t.subjectId === s.meta.subjectId)?.target ?? null }))}
      />

      {session.shortfall.length > 0 && (
        <p className="banner banner--info">
          Some sections are still being written ({session.shortfall.map((s) => s.label).join(", ")}). Those places were filled with other questions from the same subject.
        </p>
      )}

      <ReviewTabs href={reviewHref} current={tab === "coach" ? "coach" : "results"} findings={coach?.findings.filter((f) => f.tone === "fix").length ?? 0} />

      {onCoach ? (
        <CoachPanel
          view={coach}
          drillHref={(d) => `/utme/drill?subject=${encodeURIComponent(subjectMeta(d.subjectId).slug)}&pace=${d.seconds}`}
          summary={<CoachSummary id={id} initial={isCurrentSummary(session.coachSummary) ? session.coachSummary : null} available={aiAvailable} request={requestUtmeCoachSummary} />}
          trend={trend && <CoachTrend points={trend.points} reading={trend.reading} noun={UTME_TREND_NOUN} />}
        />
      ) : (
        <>
          {session.kind === "diagnostic" && (
            <div className="card utme-next">
              <div>
                <h2>Your plan is ready</h2>
                <p>Your two strongest subjects are now your banking subjects, and your daily set starts with the topics that earn the most marks for your time.</p>
              </div>
              <Link className="btn btn--primary btn--lg" href="/utme">
                See my plan
              </Link>
            </div>
          )}

          {weakest.length > 0 && (
            <section className="utme-section" aria-labelledby="weak-title">
              <div className="utme-section__head">
                <h2 id="weak-title">Topics that cost you most</h2>
                <p>They feed straight into your daily set</p>
              </div>
              <div className="card weak-grid">
                {weakest.map((l) => (
                  <div key={l.title} className="weak-item subject" style={{ "--s": subjectMeta(l.subjectId).accent } as React.CSSProperties}>
                    <span className="weak-item__ratio num">
                      {l.right}/{l.total}
                    </span>
                    <div>
                      <b>{l.title}</b>
                      <span>{subjectMeta(l.subjectId).name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <ReviewQuestions subjects={subjects.map((s) => ({ name: s.meta.name, accent: s.meta.accent, items: s.items }))} showAll={show === "all"} reviewHref={reviewHref} />
        </>
      )}
    </section>
  );
}

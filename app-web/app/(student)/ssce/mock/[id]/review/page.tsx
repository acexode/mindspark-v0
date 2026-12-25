import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { getQuestionById } from "@/lib/content/loader";
import { ssceSubject } from "@/lib/content/ssce";
import { gradeFor, isCredit, pointsToCredit } from "@/lib/domain/ssce/grades";
import { submitSsceMock } from "@/features/ssce/server/mock-actions";
import { CoachPanel } from "@/features/exam-coach/components/coach-panel";
import { CoachSummary } from "@/features/exam-coach/components/coach-summary";
import { CoachTrend } from "@/features/exam-coach/components/coach-trend";
import { requestSsceCoachSummary } from "@/features/exam-coach/server/summary-actions";
import { ReviewTabs } from "@/features/exam-coach/components/review-tabs";
import { AutoSubmit } from "@/features/utme/components/auto-submit";
import { ReviewQuestions, type ReviewItem } from "@/features/utme/components/review-questions";
import { ssceAccess } from "@/lib/server/ssce/access";
import { lineForQuestion, lineTitle } from "@/lib/server/ssce/bank";
import { aiMarkingAvailable as onlineModelAvailable } from "@/lib/server/ai/theory-marking";
import { isCurrentSummary } from "@/lib/server/exams/coach-summary";
import { SSCE_TREND_NOUN, ssceCoachOptions, ssceCoachTrend } from "@/lib/server/ssce/coach";
import { buildCoachView } from "@/lib/server/exams/coach";
import { getSsceMock, GRACE_MS } from "@/lib/server/ssce/mock-store";
import { ssceStateOf } from "@/lib/server/ssce/record";
import { gradeBands, ssceSubjectMeta } from "@/lib/server/ssce/service";

export const metadata = { title: "Paper results — Mindspark" };

function minutesBetween(from: string, to: string): number {
  return Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
}

export default async function SsceReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; tab?: string }> }) {
  const [{ id }, { show, tab }] = await Promise.all([params, searchParams]);
  const access = await ssceAccess();
  if (!access.ok) redirect("/ssce");
  const session = await getSsceMock(access.profileId, id);
  if (!session) notFound();
  // Still running: back to the paper. Handing in from here would save it with no answers.
  if (!session.submittedAt && Date.now() <= Date.parse(session.deadline) + GRACE_MS) redirect(`/ssce/mock/${id}`);
  if (!session.submittedAt || !session.marks) return <AutoSubmit id={id} submit={submitSsceMock} />;

  const section = session.sections[0];
  const exam = ssceSubject(section.subjectId);
  if (!exam) notFound();
  const meta = ssceSubjectMeta(exam);
  const marks = session.marks;
  const correct = section.questionIds.filter((q) => marks[q]).length;
  const total = section.questionIds.length;
  const percent = total ? Math.round((correct / total) * 100) : 0;
  const { bands, creditGrade } = gradeBands();
  const grade = gradeFor(percent, bands);
  const credit = isCredit(grade.grade, bands, creditGrade);
  const toCredit = pointsToCredit(percent, bands, creditGrade);
  const previous = ssceStateOf(access.profile).mocks.find((m) => m.subjectId === section.subjectId && m.at < session.submittedAt! && m.id !== session.id);
  const end = Date.parse(session.submittedAt) < Date.parse(session.deadline) ? session.submittedAt : session.deadline;

  const coach = buildCoachView(session, ssceCoachOptions(session, access.profile, meta));
  const onCoach = tab === "coach" && coach;
  const [trend, aiAvailable] = onCoach ? await Promise.all([ssceCoachTrend(access.profileId, session), onlineModelAvailable()]) : [null, false];
  const reviewHref = `/ssce/mock/${id}/review`;

  const byLine = new Map<string, { right: number; total: number }>();
  const items: ReviewItem[] = section.questionIds.flatMap((qid, i) => {
    const q = getQuestionById(qid);
    if (!q) return [];
    const lineId = lineForQuestion(qid);
    if (lineId) {
      const entry = byLine.get(lineId) ?? { right: 0, total: 0 };
      entry.total++;
      if (marks[qid]) entry.right++;
      byLine.set(lineId, entry);
    }
    const label = (optionId?: string) => q.options?.find((o) => o.id === optionId)?.text;
    return [{ id: qid, number: i + 1, stem: q.stem, media: q.media, yours: label(session.answers[qid]) ?? null, correctAnswer: label(q.correctOptionId) ?? "", correct: marks[qid] ?? false, explanation: q.explanation, flagged: session.flagged.includes(qid) }];
  });
  const weakest = [...byLine.entries()]
    .filter(([, l]) => l.total >= 2 && l.right < l.total)
    .sort(([, a], [, b]) => a.right / a.total - b.right / b.total || b.total - a.total)
    .slice(0, 6);

  return (
    <section className="page utme ssce subject" style={{ "--s": meta.accent } as CSSProperties}>
      <div className="utme-hero ssce-result">
        <div className="ssce-hero__top">
          <div>
            <span className="utme-hero__label">
              {meta.name} · {exam.objective.paper} objective
            </span>
            <div className="utme-hero__score">
              <b className="num">{correct}</b>
              <span>of {total} · {percent}%</span>
            </div>
            <p className="utme-hero__reason">
              {credit ? `At this rate the objective paper is at credit (${grade.grade}).` : `${toCredit} more percentage points reach a credit (${creditGrade}). That is about ${Math.ceil((toCredit / 100) * total)} more right answers.`}{" "}
              {minutesBetween(session.startedAt, end)} of {exam.objective.minutes} minutes used.
              {previous && ` Last paper: ${previous.correct}/${previous.total}.`}
            </p>
          </div>
          <div className="ssce-result__grade" data-credit={credit || undefined}>
            <b>{grade.grade}</b>
            <span>{grade.label}, objective only</span>
          </div>
        </div>
        <div className="utme-card__actions">
          <Link className="btn btn--primary" href={`/ssce/${meta.slug}/theory`}>
            Now practise theory
          </Link>
          <Link className="btn btn--ghost ssce-result__back" href={`/ssce/${meta.slug}`}>
            Back to {meta.name}
          </Link>
        </div>
      </div>

      {session.shortfall.length > 0 && (
        <p className="banner banner--info">Some topics had too few questions ({session.shortfall.map((s) => s.label).join(", ")}). Those places were filled from elsewhere in the subject.</p>
      )}

      <ReviewTabs href={reviewHref} current={tab === "coach" ? "coach" : "results"} findings={coach?.findings.filter((f) => f.tone === "fix").length ?? 0} />

      {onCoach ? (
        <CoachPanel
          view={coach}
          drillHref={(d) => `/ssce/${meta.slug}/drill?pace=${d.seconds}`}
          summary={<CoachSummary id={id} initial={isCurrentSummary(session.coachSummary) ? session.coachSummary : null} available={aiAvailable} request={requestSsceCoachSummary} />}
          trend={trend && <CoachTrend points={trend.points} reading={trend.reading} noun={SSCE_TREND_NOUN} />}
        />
      ) : (
        <>
          {weakest.length > 0 && (
            <section className="utme-section" aria-labelledby="weak-title">
              <div className="utme-section__head">
                <h2 id="weak-title">Topics that cost you most</h2>
                <p>Each opens ten questions on that topic</p>
              </div>
              <div className="card weak-grid">
                {weakest.map(([lineId, l]) => (
                  <Link key={lineId} href={`/ssce/${meta.slug}/practice?line=${encodeURIComponent(lineId)}`} className="weak-item subject ssce-weak">
                    <span className="weak-item__ratio num">
                      {l.right}/{l.total}
                    </span>
                    <div>
                      <b>{lineTitle(lineId)}</b>
                      <span>Practise this topic</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <ReviewQuestions subjects={[{ name: meta.name, accent: meta.accent, items }]} showAll={show === "all"} reviewHref={reviewHref} />
        </>
      )}
    </section>
  );
}

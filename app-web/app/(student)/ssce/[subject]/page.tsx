import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { getSsceContent } from "@/lib/content/ssce";
import { minutesPerTheoryQuestion } from "@/lib/domain/ssce/theory";
import { PaperLayout } from "@/features/ssce/components/paper-layout";
import { StartSsceMock } from "@/features/ssce/components/start-ssce-mock";
import { SubjectIcon } from "@/features/utme/components/subject-icon";
import { ssceAccess } from "@/lib/server/ssce/access";
import { objectivePool } from "@/lib/server/ssce/bank";
import { activeSsceMock } from "@/lib/server/ssce/mock-store";
import { ssceStateOf } from "@/lib/server/ssce/record";
import { subjectFromSlug, subjectView } from "@/lib/server/ssce/service";
import { DrillPlanItem } from "@/features/exam-coach/components/drill-plan-item";
import { DrillHistory } from "@/features/exam-coach/components/drill-history";
import { HubTrend } from "@/features/exam-coach/components/hub-trend";
import { ssceHubTrends, sscePacingDrills } from "@/lib/server/ssce/coach";
import { todayIso } from "@/lib/server/utme/service";

export const metadata = { title: "WAEC / NECO subject — Mindspark" };

export default async function SsceSubjectPage({ params }: { params: Promise<{ subject: string }> }) {
  const { subject: slug } = await params;
  const access = await ssceAccess();
  if (!access.ok) redirect("/ssce");
  const meta = subjectFromSlug(slug);
  if (!meta) notFound();

  const view = subjectView(access.profile, meta);
  const { objective, theory } = meta.exam;
  const [running, drills, trends] = await Promise.all([activeSsceMock(access.profileId), sscePacingDrills(access.profileId, access.profile, todayIso()), ssceHubTrends(access.profileId)]);
  const trend = trends.get(meta.subjectId);
  const drillsDone = (ssceStateOf(access.profile).drills ?? []).filter((d) => d.subjectId === meta.subjectId);
  const drill = drills.get(meta.subjectId);
  const stats = ssceStateOf(access.profile).lineStats;
  const syllabus = getSsceContent().syllabi.get(meta.subjectId);
  const counts = new Map<string, number>();
  for (const q of objectivePool(meta.subjectId)) if (!q.passageId) counts.set(q.lineId, (counts.get(q.lineId) ?? 0) + 1);
  const perQuestion = minutesPerTheoryQuestion(theory.minutes, theory.sections);

  return (
    <section className="page utme ssce subject" style={{ "--s": meta.accent } as CSSProperties}>
      <header className="utme-head">
        <div className="ssce-title">
          <span className="target-row__icon ssce-title__icon">
            <SubjectIcon name={meta.icon} size={24} />
          </span>
          <div>
            <span className="eyebrow">WAEC · NECO</span>
            <h1>{meta.name}</h1>
          </div>
        </div>
        <Link className="utme-chip" href="/ssce">
          ← All subjects
        </Link>
      </header>

      {running && (
        <div className="card utme-next">
          <div>
            <h2>You have an objective paper in progress</h2>
            <p>The clock kept running while you were away. Finish it before starting another.</p>
          </div>
          <Link className="btn btn--primary btn--lg" href={`/ssce/mock/${running.id}`}>
            Resume
          </Link>
        </div>
      )}

      {drill && (
        <section className="utme-section" aria-labelledby="drill-title">
          <div className="utme-section__head">
            <h2 id="drill-title">Before your next paper</h2>
            <p>From the coach on your last objective paper</p>
          </div>
          <DrillPlanItem drill={drill} subjectName={meta.shortName} accent={meta.accent} href={`/ssce/${slug}/drill?pace=${drill.seconds}`} reviewHref={`/ssce/mock/${drill.sessionId}/review`} />
        </section>
      )}

      <div className="ssce-actions">
        <article className="card ssce-action ssce-action--feature">
          <span className="utme-card__kicker">Timed paper</span>
          <h2>
            {objective.paper}: {objective.questionCount} objective questions
          </h2>
          <p>
            {objective.minutes} minutes, about {Math.round((objective.minutes * 60) / objective.questionCount)} seconds a question. Marked the moment you submit, with every
            explanation.
          </p>
          {!running && <StartSsceMock subjectId={meta.subjectId} label="Start the objective paper" />}
          {view.lastMock && (
            <p className="ssce-action__fine num">
              Last paper: {view.lastMock.correct}/{view.lastMock.total}
            </p>
          )}
        </article>

        <article className="card ssce-action">
          <span className="utme-card__kicker">Theory</span>
          <h2>Write it, then mark it</h2>
          <p>
            {view.theoryCount} questions with WAEC-style marking guides. Aim for about {perQuestion} minutes each.
            {view.theory.average !== null && ` Your average: ${view.theory.average}% over ${view.theory.attempted}.`}
          </p>
          <Link className="btn btn--secondary" href={`/ssce/${slug}/theory`}>
            {view.theory.attempted > 0 ? "Next theory question" : "Write your first answer"}
          </Link>
        </article>

        <article className="card ssce-action">
          <span className="utme-card__kicker">Objective practice</span>
          <h2>Ten questions, instant feedback</h2>
          <p>{view.estimate.reason}</p>
          <Link className="btn btn--secondary" href={`/ssce/${slug}/practice`}>
            Practise mixed topics
          </Link>
        </article>
      </div>

      {trend && <HubTrend points={trend.points} reading={trend.reading} href={`/ssce/mock/${trend.sessionId}/review?tab=coach`} kicker={`Your last ${trend.points.length} timed papers`} accent={meta.accent} />}
      <DrillHistory drills={drillsDone} />

      <PaperLayout exam={meta.exam} />

      {syllabus && (
        <section className="utme-section" aria-labelledby="topics-title">
          <div className="utme-section__head">
            <h2 id="topics-title">Topics in the syllabus</h2>
            <p>Pick one to practise just that topic</p>
          </div>
          <div className="card ssce-topics">
            {syllabus.sections.map((section) => (
              <div key={section.id} className="ssce-topics__section">
                <h3>{section.name}</h3>
                <ul>
                  {section.lines.map((line) => {
                    const s = stats[line.id];
                    const n = counts.get(line.id) ?? 0;
                    const accuracy = s && s.attempts > 0 ? Math.round((s.correct / s.attempts) * 100) : null;
                    return (
                      <li key={line.id}>
                        {n > 0 ? (
                          <Link href={`/ssce/${slug}/practice?line=${encodeURIComponent(line.id)}`} className="ssce-topic">
                            <span className="ssce-topic__title">{line.title}</span>
                            <span className="ssce-topic__bar" aria-hidden="true">
                              <span style={{ width: `${accuracy ?? 0}%` }} />
                            </span>
                            <span className="ssce-topic__stat num">{accuracy === null ? `${n} questions` : `${accuracy}% of ${s!.attempts}`}</span>
                          </Link>
                        ) : (
                          <span className="ssce-topic" data-empty>
                            <span className="ssce-topic__title">{line.title}</span>
                            <span className="ssce-topic__stat">Theory only</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

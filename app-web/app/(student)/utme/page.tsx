import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpenText } from "@phosphor-icons/react/dist/ssr";
import { getUtmeContent } from "@/lib/content/utme";
import { questionsForMinutes } from "@/lib/domain/utme/plan";
import { MockCard, TodayCard } from "@/features/utme/components/plan-cards";
import { ScoreHero } from "@/features/utme/components/score-hero";
import { TargetTable } from "@/features/utme/components/target-table";
import { UtmeGate } from "@/features/utme/components/utme-gate";
import { utmeAccess } from "@/lib/server/utme/access";
import { activeMock } from "@/lib/server/utme/mock-store";
import { utmeHubTrend, utmePacingDrill } from "@/lib/server/utme/coach";
import { DrillHistory } from "@/features/exam-coach/components/drill-history";
import { HubTrend } from "@/features/exam-coach/components/hub-trend";
import { buildToday, minutesOn, overview, subjectMeta, todayIso } from "@/lib/server/utme/service";

export const metadata = { title: "UTME — Mindspark" };

export default async function UtmeHubPage() {
  const access = await utmeAccess();
  if (!access.ok) {
    if (access.reason === "no-account") return <UtmeGate />;
    redirect(access.status === 401 ? "/signup" : "/home");
  }

  const today = todayIso();
  const view = overview(access.profile, today);
  if (!view) redirect("/utme/setup");

  const content = getUtmeContent();
  const course = content.combinations?.courses.find((c) => c.id === view.state.courseId);
  const novel = content.novel;
  const hasEvidence = view.prediction.subjects.some((s) => s.evidence > 0);
  const frozen = view.state.todaySet?.date === today ? view.state.todaySet : null;
  const [running, drill, trend] = await Promise.all([
    activeMock(access.profileId),
    view.targets ? utmePacingDrill(access.profileId, access.profile, today) : null,
    utmeHubTrend(access.profileId),
  ]);
  const preview = frozen ?? (view.targets ? buildToday(access.profile, today, drill) : null);
  const minutes = minutesOn(view.state, today);
  const drillMeta = drill ? subjectMeta(drill.subjectId) : null;
  const year = view.state.examDate.slice(0, 4);

  return (
    <section className="page utme">
      <header className="utme-head">
        <div>
          <span className="eyebrow">UTME {year}</span>
          <h1>{view.targets ? "Your road to 220" : "Let’s get you to 220"}</h1>
        </div>
        <div className="utme-head__meta">
          {course && <span className="utme-chip">{course.name}</span>}
          {view.subjects.map((s) => (
            <span className="utme-chip" key={s.subjectId} style={{ "--s": s.accent } as React.CSSProperties}>
              <span className="utme-chip__dot" aria-hidden="true" />
              {s.name}
            </span>
          ))}
          <Link className="utme-chip" href="/utme/setup">
            Edit
          </Link>
        </div>
      </header>

      <ScoreHero
        total={view.targets && hasEvidence ? view.prediction.total : null}
        reason={view.prediction.reason}
        targetTotal={view.targetTotal}
        promiseTotal={view.promiseTotal}
        promise={view.promise}
        daysToExam={view.daysToExam}
        examDate={view.state.examDate}
      />

      <section className="utme-section" aria-labelledby="subjects-title">
        <div className="utme-section__head">
          <h2 id="subjects-title">Where the marks come from</h2>
          <p>{view.targets ? `Targets add up to ${view.targets.reduce((n, t) => n + t.target, 0)}` : "Targets are set by the diagnostic"}</p>
        </div>
        <TargetTable subjects={view.subjects} predictions={view.prediction.subjects} targets={view.targets} gaps={view.gaps} />
      </section>

      <div className="utme-grid">
        {view.targets && view.phase && preview ? (
          <TodayCard
            phase={view.phase}
            questions={preview.questionIds.length || questionsForMinutes(minutes)}
            minutes={minutes}
            done={view.state.planDays[today]?.done ?? 0}
            reviewsDue={view.reviewsDue}
            focus={preview.focus}
            subjects={view.subjects}
            drill={
              drill && drillMeta
                ? { drill, subjectName: drillMeta.name, accent: drillMeta.accent, href: `/utme/drill?subject=${encodeURIComponent(drillMeta.slug)}&pace=${drill.seconds}`, reviewHref: `/utme/mock/${drill.sessionId}/review` }
                : undefined
            }
          />
        ) : (
          <article className="card utme-card">
            <div>
              <span className="utme-card__kicker">Your daily plan</span>
              <h3 style={{ marginTop: 10 }}>Unlocks after the diagnostic</h3>
              <p className="utme-card__lede">
                Each day you will get about {questionsForMinutes(minutes)} questions, chosen from the topics that earn you the most marks for the time you have.
                Mistakes come back after 1, 3 and 7 days until they stick.
              </p>
            </div>
          </article>
        )}
        <MockCard mocks={view.state.mocks} targetTotal={view.targetTotal} hasActive={running?.id ?? null} />
      </div>

      {trend && (
        <section className="utme-section" aria-labelledby="trend-title">
          <div className="utme-section__head">
            <h2 id="trend-title">Since your last {trend.points.length} mocks</h2>
            <p>Pace, slips and blanks, worked out by the coach</p>
          </div>
          <HubTrend points={trend.points} reading={trend.reading} href={`/utme/mock/${trend.sessionId}/review?tab=coach`} kicker={trend.paperName} />
        </section>
      )}

      <DrillHistory drills={view.state.drills ?? []} nameOf={(id) => view.subjects.find((s) => s.subjectId === id)?.name} />

      {novel && (
        <article className="card utme-novel-card">
          <span className="utme-novel-card__icon" aria-hidden="true">
            <BookOpenText size={26} weight="duotone" />
          </span>
          <div>
            <span className="utme-card__kicker">Reading text</span>
            <h3>
              {novel.title} by {novel.author}
            </h3>
            <p>Every candidate answers questions on the set novel. Chapter notes, characters, themes and practice in one place.</p>
          </div>
          <Link className="btn btn--secondary" href="/utme/novel">
            Study the novel
          </Link>
        </article>
      )}
    </section>
  );
}

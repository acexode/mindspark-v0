import { redirect } from "next/navigation";
import { getSsceContent } from "@/lib/content/ssce";
import { GradeRuler } from "@/features/ssce/components/grade-ruler";
import { SsceGate } from "@/features/ssce/components/ssce-gate";
import { SubjectCard } from "@/features/ssce/components/subject-card";
import { ssceAccess } from "@/lib/server/ssce/access";
import { gradeBands, hubView } from "@/lib/server/ssce/service";
import { DrillPlanItem } from "@/features/exam-coach/components/drill-plan-item";
import { ssceHubTrends, sscePacingDrills } from "@/lib/server/ssce/coach";
import { HubTrend } from "@/features/exam-coach/components/hub-trend";
import { todayIso } from "@/lib/server/utme/service";

export const metadata = { title: "WAEC / NECO — Mindspark" };

export default async function SsceHubPage() {
  const access = await ssceAccess();
  if (!access.ok) {
    if (access.reason === "no-account") return <SsceGate />;
    redirect(access.status === 401 ? "/signup" : "/home");
  }

  const views = hubView(access.profile);
  const { bands, creditGrade } = gradeBands();
  const measured = views.filter((v) => v.estimate.enough);
  const credits = measured.filter((v) => v.credit).length;
  const theoryDone = views.reduce((n, v) => n + v.theory.attempted, 0);
  const note = getSsceContent().exam?.note;
  const [drills, trends] = await Promise.all([sscePacingDrills(access.profileId, access.profile, todayIso()), ssceHubTrends(access.profileId)]);
  const trendViews = views.filter((v) => trends.has(v.subjectId));
  const drillViews = views.filter((v) => drills.has(v.subjectId));

  return (
    <section className="page utme ssce">
      <header className="utme-head">
        <div>
          <span className="eyebrow">WAEC · NECO</span>
          <h1>Five credits, one subject at a time</h1>
        </div>
        <div className="utme-head__meta">
          <span className="utme-chip">Credit is {creditGrade} or better</span>
          <span className="utme-chip">No marks off for wrong objective answers</span>
        </div>
      </header>

      <div className="utme-hero ssce-hero">
        <div className="ssce-hero__top">
          <div>
            <span className="utme-hero__label">Objective papers at credit</span>
            {measured.length > 0 ? (
              <>
                <div className="utme-hero__score">
                  <b>{credits}</b>
                  <span>of {measured.length} measured</span>
                </div>
                <p className="utme-hero__reason">
                  {measured.length < views.length
                    ? `${views.length - measured.length} subject${views.length - measured.length === 1 ? " needs" : "s need"} ten objective answers before it gets an estimate.`
                    : "Every subject has an estimate."}{" "}
                  Estimates use objective answers only. {note}
                </p>
              </>
            ) : (
              <div className="utme-hero__empty">
                <h2>Start with ten questions in any subject</h2>
                <p>Each answer moves your subject toward an estimated grade. Theory answers you mark yourself against the WAEC-style marking guide.</p>
              </div>
            )}
          </div>
          <div className="utme-countdown">
            <b className="num">{theoryDone}</b>
            <span>theory answers marked</span>
          </div>
        </div>
        <GradeRuler
          bands={bands}
          creditGrade={creditGrade}
          dots={measured.map((v) => ({ subjectId: v.subjectId, short: v.shortName, accent: v.accent, percent: v.estimate.percent }))}
        />
      </div>

      {drillViews.length > 0 && (
        <section className="utme-section" aria-labelledby="ssce-drills">
          <div className="utme-section__head">
            <h2 id="ssce-drills">Timed drills from your last papers</h2>
            <p>Ten questions against the clock; nothing is taken off</p>
          </div>
          <div className="ssce-drills">
            {drillViews.map((v) => {
              const drill = drills.get(v.subjectId)!;
              return <DrillPlanItem key={v.subjectId} drill={drill} subjectName={v.shortName} accent={v.accent} href={`/ssce/${v.slug}/drill?pace=${drill.seconds}`} reviewHref={`/ssce/mock/${drill.sessionId}/review`} />;
            })}
          </div>
        </section>
      )}

      {trendViews.length > 0 && (
        <section className="utme-section" aria-labelledby="ssce-trends">
          <div className="utme-section__head">
            <h2 id="ssce-trends">How your timed papers are going</h2>
            <p>From the third paper in a subject</p>
          </div>
          <div className="hub-trends">
            {trendViews.map((v) => {
              const t = trends.get(v.subjectId)!;
              return <HubTrend key={v.subjectId} points={t.points} reading={t.reading} href={`/ssce/mock/${t.sessionId}/review?tab=coach`} kicker={`${v.shortName} · last ${t.points.length} papers`} accent={v.accent} />;
            })}
          </div>
        </section>
      )}

      <section className="utme-section" aria-labelledby="ssce-subjects">
        <div className="utme-section__head">
          <h2 id="ssce-subjects">Your subjects</h2>
          <p>Objective and theory practice for each, with timed papers</p>
        </div>
        <div className="ssce-subjects">
          {views.map((v) => (
            <SubjectCard key={v.subjectId} view={v} />
          ))}
        </div>
      </section>
    </section>
  );
}

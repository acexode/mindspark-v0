import Link from "next/link";
import type { CSSProperties } from "react";
import { GearSix } from "@phosphor-icons/react/dist/ssr";
import { getSubject } from "@/lib/content/loader";
import { EmptyState } from "@/components/ui/empty-state";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { plannerToday, showWeekPlan, weekPlanFor } from "@/lib/server/planner/service";
import { PlannerSetup } from "@/features/planner/components/planner-setup";
import { TodaySessions } from "@/features/planner/components/today-sessions";
import { WeekGrid } from "@/features/planner/components/week-grid";
import { longDate, minutesLabel } from "@/features/planner/components/slot-kind";
import { addDays, mondayOf } from "@/lib/domain/planner/dates";
import { PatternPlanItems } from "@/features/mistakes/components/patterns/pattern-agenda";
import { agendaFor } from "@/lib/server/misconceptions/service";

export const metadata = { title: "Study planner — Mindspark" };
export const dynamic = "force-dynamic";

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ edit?: string; week?: string }> }) {
  const { edit, week } = await searchParams;
  const read = await readProfileOrDefault();
  const today = plannerToday();
  const courses = read.selectedSubjectIds.flatMap((id) => {
    const s = getSubject(id);
    return s ? [{ id, name: s.courseCode ? `${s.courseCode} ${s.name}` : s.name, accent: s.accentColor }] : [];
  });

  if (courses.length === 0) {
    return (
      <section className="page">
        <EmptyState
          title="Choose your subjects first"
          description="The planner shares your week across the subjects you study, so it needs at least one."
          actionLabel="Browse the library"
          actionHref="/library"
        />
      </section>
    );
  }

  const { profile, plan: thisWeek } = await showWeekPlan(read, today);
  if (!thisWeek || edit) {
    const s = profile.planner?.settings;
    return (
      <section className="page planner">
        <header className="page-header">
          <div>
            <span className="eyebrow">Study planner</span>
            <h1>{s ? "Change your plan" : "Plan your week around your exam"}</h1>
            <p>Tell us when your exam is and when you can study. We share the time across your subjects, weakest first, and adjust it as you learn.</p>
          </div>
        </header>
        <PlannerSetup
          level={profile.educationLevel}
          courses={courses}
          today={today}
          initial={s ? { examDate: s.examDate, subjectExamDates: s.subjectExamDates, dayMinutes: [...s.dayMinutes] } : null}
        />
      </section>
    );
  }

  // With nothing left this week (say, a Sunday rest day), the week ahead is what matters.
  const nothingAhead = !thisWeek.days.some((d) => !d.past && !d.isToday && d.slots.length > 0) && !thisWeek.days.find((d) => d.isToday)?.slots.some((s) => s.status === null);
  const showNext = week === "next" || (week !== "this" && nothingAhead);
  const plan = showNext ? weekPlanFor(profile, today, addDays(mondayOf(today), 7))! : thisWeek;
  const todayPlan = thisWeek.days.find((d) => d.isToday)!;
  const doneToday = todayPlan.slots.filter((s) => s.status === "done").length;
  const progress = showNext ? 0 : plan.totals.planned > 0 ? plan.totals.done / plan.totals.planned : 0;

  return (
    <section className="page planner">
      <header className="page-header">
        <div>
          <span className="eyebrow">Study planner · {longDate(today)}</span>
          <h1>Your week</h1>
          <p>Built from your mastery and your exam date. Today stays as it is; the days ahead change as you learn. It is a suggestion: study something else whenever you need to.</p>
        </div>
        <div className="planner-head-side">
          {plan.nextExam && (
            <div className="planner-countdown">
              <strong className="text-num">{plan.nextExam.days}</strong>
              <span>
                day{plan.nextExam.days === 1 ? "" : "s"} to
                <br />
                {plan.nextExam.subjectNames.length === courses.length || plan.nextExam.subjectNames.length > 2 ? "your exams" : plan.nextExam.subjectNames.join(" & ")}
              </span>
            </div>
          )}
          <Link href="/planner?edit=1" className="btn btn--secondary btn--sm">
            <GearSix size={16} aria-hidden /> Change plan
          </Link>
        </div>
      </header>

      <div className="planner-top">
        <section className="planner-today" aria-labelledby="planner-today-title">
          <div className="planner-today__head">
            <h2 id="planner-today-title">Today</h2>
            <span className="text-sm text-muted">
              {todayPlan.slots.length === 0 ? todayPlan.note ?? "Nothing planned" : `${doneToday} of ${todayPlan.slots.length} done · ${minutesLabel(todayPlan.minutes)}`}
            </span>
          </div>
          <PatternPlanItems items={agendaFor(profile)} />
          {todayPlan.slots.length > 0 ? (
            <TodaySessions day={todayPlan} />
          ) : (
            <p className="planner-today__rest">
              {todayPlan.note === "Rest day" ? "No study planned today. Rest counts too; your next sessions are in the week below." : "Nothing left to plan here."}
            </p>
          )}
        </section>

        <aside className="planner-shares" aria-labelledby="planner-shares-title">
          <h2 id="planner-shares-title">Where the time goes</h2>
          {!showNext && <div className="planner-progress" role="img" aria-label={`${plan.totals.done} of ${plan.totals.planned} sessions done this week`}>
            <span style={{ "--p": progress } as CSSProperties} />
          </div>}
          {showNext ? (
            <p className="planner-shares__total text-sm">
              Next week: <strong className="text-num">{plan.totals.planned}</strong> sessions · {minutesLabel(plan.totals.minutes)} planned
            </p>
          ) : (
            <p className="planner-shares__total text-sm">
              <strong className="text-num">{plan.totals.done}</strong> of {plan.totals.planned} sessions done this week · {minutesLabel(plan.totals.minutes)} planned
            </p>
          )}
          <ul>
            {plan.shares.map((share) => (
              <li key={share.subjectId} style={{ "--s": share.accent } as CSSProperties}>
                <div className="planner-share__row">
                  <span className="utme-chip__dot" aria-hidden />
                  <strong>{share.name}</strong>
                  <span className="planner-share__mastery text-num">{share.averageMastery}%</span>
                </div>
                <p>{share.reason}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <section className="planner-week" aria-labelledby="planner-week-title">
        <div className="planner-week__head">
          <h2 id="planner-week-title">{showNext ? "Next week" : "This week"}</h2>
          <nav className="segmented" aria-label="Week">
            <Link href="/planner?week=this" className="segmented__btn" aria-current={!showNext ? "page" : undefined}>
              This week
            </Link>
            <Link href="/planner?week=next" className="segmented__btn" aria-current={showNext ? "page" : undefined}>
              Next week
            </Link>
          </nav>
        </div>
        <WeekGrid days={plan.days} />
      </section>
    </section>
  );
}

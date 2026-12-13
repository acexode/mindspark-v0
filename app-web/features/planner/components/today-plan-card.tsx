import Link from "next/link";
import { ArrowRight, CalendarCheck } from "@phosphor-icons/react/dist/ssr";
import type { WeekPlan } from "@/lib/domain/planner/types";
import { TodaySessions } from "./today-sessions";

const SHOWN = 4;

/** The home page's view of the planner: today's sessions, or an invitation to set it up. */
export function TodayPlanCard({ plan }: { plan: WeekPlan | null }) {
  if (!plan) {
    return (
      <section className="today-plan is-empty" aria-labelledby="today-plan-title">
        <span className="today-plan__icon" aria-hidden>
          <CalendarCheck size={22} />
        </span>
        <div>
          <h2 id="today-plan-title">Plan your week</h2>
          <p>Add your exam date and the time you have. We build a timetable that puts your weakest topics first.</p>
          <Link href="/planner" className="today-plan__link">
            Set up the planner <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </section>
    );
  }

  const today = plan.days.find((d) => d.isToday)!;
  const done = today.slots.filter((s) => s.status === "done").length;
  const day = { ...today, slots: today.slots.filter((s) => s.status === null).slice(0, SHOWN) };
  const allDone = today.slots.length > 0 && day.slots.length === 0;

  return (
    <section className="today-plan" aria-labelledby="today-plan-title">
      <header className="today-plan__head">
        <h2 id="today-plan-title">Today&apos;s plan</h2>
        {today.slots.length > 0 && (
          <span className="today-plan__count text-num">
            {done}/{today.slots.length} done
          </span>
        )}
      </header>
      {today.slots.length === 0 ? (
        <p className="today-plan__note">{today.note === "Rest day" ? "Rest day. Nothing planned." : "Nothing planned today."}</p>
      ) : allDone ? (
        <p className="today-plan__note">All of today&apos;s sessions are marked. Well done.</p>
      ) : (
        <TodaySessions day={day} compact />
      )}
      <Link href="/planner" className="today-plan__link">
        See the week <ArrowRight size={14} aria-hidden />
      </Link>
    </section>
  );
}

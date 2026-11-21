import type { WeekDay } from "@/lib/domain/student/activity";

/** Bar height as a percent of the busiest day. A day with any activity never shrinks to nothing. */
function heightPercent(count: number, max: number): number {
  if (count === 0) return 0;
  return Math.max(8, Math.round((count / max) * 100));
}

function summary(days: WeekDay[]): string {
  return days
    .map((d) => `${d.isToday ? "today" : d.label} ${d.future ? "to come" : `${d.answered} answered`}`)
    .join(", ");
}

/** A week of questions answered, Monday to Sunday. The values are printed on the bars so it never relies on colour or height. */
export function WeekChart({ days }: { days: WeekDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.answered));
  return (
    <div>
      <div className="bar-chart" role="img" aria-label={`Questions answered this week: ${summary(days)}`}>
        {days.map((d) => (
          <div key={d.date} className={d.isToday ? "bar-chart__col is-today" : "bar-chart__col"}>
            <b>{d.future ? "–" : d.answered}</b>
            <i style={{ height: `${heightPercent(d.answered, max)}%` }} />
          </div>
        ))}
      </div>
      <div className="bar-chart__days" aria-hidden>
        {days.map((d) => (
          <span key={d.date}>{d.isToday ? "Today" : d.label}</span>
        ))}
      </div>
    </div>
  );
}

/** A small, label-free version for cards. Decorative: the figure beside it carries the meaning. */
export function Sparkline({ days }: { days: WeekDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.answered));
  return (
    <div className="sparkline" aria-hidden>
      {days.map((d) => (
        <i key={d.date} className={d.isToday ? "is-today" : undefined} style={{ height: `${Math.max(6, heightPercent(d.answered, max))}%` }} />
      ))}
    </div>
  );
}

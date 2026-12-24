import type { LogEntry } from "@/lib/domain/schools/types";

/** What was done at the school, newest first, a day at a time. */
export function RecordList({ entries, timeZone }: { entries: LogEntry[]; timeZone: string }) {
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone });
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  const days = new Map<string, LogEntry[]>();
  for (const e of entries) {
    const on = day.format(Date.parse(e.at));
    days.set(on, [...(days.get(on) ?? []), e]);
  }
  return (
    <div className="sch-record">
      {[...days].map(([on, list]) => (
        <section key={on}>
          <h3>{on}</h3>
          <ul>
            {list.map((e) => (
              <li key={e.id}>
                <time dateTime={e.at} className="num">
                  {time.format(Date.parse(e.at))}
                </time>
                <p>
                  {e.said}
                  <span>{e.actorName}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

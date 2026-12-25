import { classLevelName } from "@/lib/domain/classes/labels";
import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, Printer } from "@phosphor-icons/react/dist/ssr";
import { getSubject } from "@/lib/content/loader";
import { formatClock } from "@/lib/domain/arena/timing";
import { readArena } from "@/lib/domain/arena/types";
import { pastWeeks, WEEKLY_SIZE, weekLabel } from "@/lib/domain/arena/week";
import { StartButton } from "@/features/arena/components/start-button";
import { arenaPlayer } from "@/lib/server/arena/access";
import { hubView } from "@/lib/server/arena/views";

export const metadata = { title: "Weekly tournament — Arena — Mindspark" };
export const dynamic = "force-dynamic";

export default async function WeeklyPage() {
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const view = hubView(player.profile);
  const klass = classLevelName(player.profile.classLevel);
  const subjects = view.subjects.filter((s) => s.hasWeekly);
  const past = pastWeeks(readArena(player.profile.arena).weekly, view.week.id);

  return (
    <section className="page arena">
      <Link className="arena-back" href="/arena/blackout">
        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        Arena
      </Link>
      <header className="arena-head">
        <div>
          <span className="eyebrow">Weekly tournament</span>
          <h1>{weekLabel(view.week)}</h1>
          <p>
            One set of {WEEKLY_SIZE} questions per subject, the same for every {klass} student on any laptop, easiest first. Your first finished attempt goes on your
            card; print it or read it out, and compare with your class.
          </p>
        </div>
      </header>

      <ol className="arena-steps" aria-label="How the week works">
        <li>
          <b>Same set</b>
          <span>Fixed by the week, the subject and your class. A new set each Monday.</span>
        </li>
        <li>
          <b>One card</b>
          <span>The first attempt you finish is the one that counts. Later runs are practice.</span>
        </li>
        <li>
          <b>Check the code</b>
          <span>Two cards with the same set code had exactly the same questions.</span>
        </li>
      </ol>

      <ul className="arena-weekly">
        {subjects.map((s) => (
          <li key={s.id} className="card arena-weekly__row" style={{ ["--s" as string]: s.accent }}>
            <div className="arena-weekly__name">
              <h2>{s.name}</h2>
              <p>
                {s.weekly ? (
                  <>
                    On your card: <b className="num">{s.weekly.score} of {s.weekly.total}</b> in <span className="num">{formatClock(s.weekly.ms)}</span>
                    {s.weekly.attempts > 1 && ` · ${s.weekly.attempts - 1} practice ${s.weekly.attempts === 2 ? "run" : "runs"}`}
                  </>
                ) : (
                  "Not played this week"
                )}
              </p>
            </div>
            {s.weekly && <span className="arena-weekly__code num">{s.weekly.setCode}</span>}
            <div className="arena-weekly__actions">
              {s.weekly ? (
                <>
                  <Link className="btn btn--primary btn--sm" href={`/arena/weekly/${s.slug}/card` as Route}>
                    <Printer size={16} weight="bold" aria-hidden="true" />
                    Card
                  </Link>
                  <StartButton request={{ mode: "weekly", subjectId: s.id }} variant="secondary" size="sm" label="Practice run" ariaLabel={`Practice run of the ${s.name} set`} />
                </>
              ) : (
                <StartButton request={{ mode: "weekly", subjectId: s.id }} size="sm" label="Start the set" ariaLabel={`Start the ${s.name} set`} />
              )}
            </div>
          </li>
        ))}
      </ul>

      {past.length > 0 && (
        <section className="arena-past" aria-labelledby="past-title">
          <h2 id="past-title">Past weeks</h2>
          <ul>
            {past.map(({ week, cards }) => (
              <li key={week.id}>
                <span>{weekLabel(week)}</span>
                <span>
                  {cards.map((c) => (
                    <span key={c.subjectId}>
                      {getSubject(c.subjectId)?.name ?? "A subject"} <b className="num">{c.score} of {c.total}</b>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

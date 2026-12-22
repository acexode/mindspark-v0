import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarCheck, LockSimple, Sword, Timer } from "@phosphor-icons/react/dist/ssr";
import { formatClock } from "@/lib/domain/arena/timing";
import { BOT_NAME } from "@/lib/domain/arena/types";
import { ratingBand } from "@/lib/domain/arena/rating";
import { weekLabel } from "@/lib/domain/arena/week";
import { arenaPlayer } from "@/lib/server/arena/access";
import { hubView } from "@/lib/server/arena/views";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Arena — Mindspark" };
export const dynamic = "force-dynamic";

function daysLeft(end: string, now = new Date()): string {
  const days = Math.max(0, Math.round((Date.parse(`${end}T23:59:59+01:00`) - now.getTime()) / 86_400_000));
  return days === 0 ? "Ends tonight" : days === 1 ? "Ends tomorrow" : `${days} days left`;
}

export default async function ArenaHome() {
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const view = hubView(player.profile);
  if (view.subjects.length === 0) {
    return (
      <section className="page">
        <EmptyState title="The Arena opens when there are questions" description="None of your subjects has enough reviewed questions yet." actionLabel="Practise instead" actionHref="/practice" />
      </section>
    );
  }
  const rated = view.subjects.filter((s) => s.rating);
  const mine = view.subjects.filter((s) => s.mine);
  const shown = mine.length > 0 ? mine : view.subjects;
  const others = view.subjects.filter((s) => !shown.includes(s));
  const weeklyDone = shown.filter((s) => s.weekly).length;
  const weeklyTotal = shown.filter((s) => s.hasWeekly).length;

  return (
    <section className="page arena">
      <header className="arena-head">
        <div>
          <span className="eyebrow">Arena</span>
          <h1>Play a close match</h1>
          <p>
            Duel {BOT_NAME}, a computer opponent pitched near your level, chase your own best, or take this week&rsquo;s set. Every answer counts as practice, and a
            wrong one never costs a mark.
          </p>
        </div>
      </header>

      <div className="arena-hero arena-hub">
        <div className="arena-hub__ratings">
          <span className="arena-hero__label">
            Your ratings
            <span className="arena-private">
              <LockSimple size={12} weight="bold" aria-hidden="true" /> Only you see these
            </span>
          </span>
          {rated.length === 0 ? (
            <>
              <div className="arena-hub__empty">
                <h2>No rating yet</h2>
                <p>Your first duel in a subject sets a rating from your mastery there. Win and it rises; lose and it settles.</p>
              </div>
              <ul className="arena-ratings arena-ratings--start">
                {shown.slice(0, 3).map((s) => (
                  <li key={s.id} style={{ ["--s" as string]: s.accent }}>
                    <span className="arena-ratings__name">
                      <i aria-hidden="true" />
                      {s.name}
                    </span>
                    <b className="num">{s.startRating}</b>
                    <span className="arena-ratings__band">Starts near</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <ul className="arena-ratings">
              {rated.slice(0, 4).map((s) => (
                <li key={s.id} style={{ ["--s" as string]: s.accent }}>
                  <span className="arena-ratings__name">
                    <i aria-hidden="true" />
                    {s.name}
                  </span>
                  <b className="num">{s.rating!.rating}</b>
                  <span className="arena-ratings__band">
                    {ratingBand(s.rating!.rating)} · <span className="num">{s.rating!.wins}–{s.rating!.draws}–{s.rating!.losses}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="arena-hub__week">
          <span className="arena-hero__label">
            <CalendarCheck size={14} weight="bold" aria-hidden="true" /> Weekly tournament
          </span>
          <h2>{weekLabel(view.week).split(" · ")[1]}</h2>
          <p>
            Everyone in {player.profile.classLevel.replace("Year", "Year ")} gets the same twelve questions this week. {daysLeft(view.week.end)}.
          </p>
          <div className="arena-hub__weekfoot">
            <span className="num">
              {weeklyDone} of {weeklyTotal} {weeklyTotal === 1 ? "card" : "cards"} done
            </span>
            <Link className="btn btn--primary arena-btn-on-ink" href="/arena/weekly">
              This week&rsquo;s sets
              <ArrowRight size={16} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <section className="arena-section" aria-labelledby="subjects-title">
        <div className="arena-section__head">
          <h2 id="subjects-title">Choose a subject</h2>
          <p>Then a topic: duels are 8 questions, best runs 10</p>
        </div>
        <ul className="arena-subjects">
          {shown.map((s) => (
            <li key={s.id} className="card arena-subject" style={{ ["--s" as string]: s.accent }}>
              <div className="arena-subject__top">
                <h3>{s.name}</h3>
                <span className="arena-subject__rating num">{s.rating ? s.rating.rating : "Unrated"}</span>
              </div>
              <p className="arena-subject__meta">
                {s.topics} {s.topics === 1 ? "topic" : "topics"} ready
                {s.rating ? ` · ${s.rating.games} ${s.rating.games === 1 ? "duel" : "duels"}` : ` · first duel starts near ${s.startRating}`}
              </p>
              <div className="arena-subject__actions">
                <Link className="btn btn--primary btn--sm" href={`/arena/${s.slug}?mode=duel` as Route}>
                  <Sword size={16} weight="bold" aria-hidden="true" />
                  Duel
                </Link>
                <Link className="btn btn--secondary btn--sm" href={`/arena/${s.slug}?mode=best` as Route}>
                  <Timer size={16} weight="bold" aria-hidden="true" />
                  Beat your best
                </Link>
              </div>
            </li>
          ))}
        </ul>
        {others.length > 0 && (
          <details className="arena-more">
            <summary>Other subjects ({others.length})</summary>
            <ul className="arena-more__list">
              {others.map((s) => (
                <li key={s.id}>
                  <Link href={`/arena/${s.slug}?mode=duel` as Route}>{s.name}</Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <div className="arena-columns">
        <section className="arena-section" aria-labelledby="recent-title">
          <div className="arena-section__head">
            <h2 id="recent-title">Recent matches</h2>
          </div>
          {view.recent.length === 0 ? (
            <p className="arena-quiet">Your matches will appear here.</p>
          ) : (
            <ul className="card arena-list">
              {view.recent.map((m) => (
                <li key={m.matchId}>
                  <Link href={`/arena/match/${m.matchId}/result` as Route}>
                    <span className="arena-list__main">
                      <b>{m.topicName ?? `${m.subjectName} weekly set`}</b>
                      <small>{m.mode === "duel" ? `Duel · ${m.subjectName}` : m.mode === "best" ? `Best run · ${m.subjectName}` : "Weekly tournament"}</small>
                    </span>
                    <span className="arena-list__score num" data-outcome={m.outcome}>
                      {m.mode === "duel" ? `${m.score}–${m.opponentScore}` : `${m.score}/${m.total}`}
                    </span>
                    {m.ratingChange !== undefined && (
                      <span className="arena-list__delta num" data-sign={m.ratingChange > 0 ? "up" : m.ratingChange < 0 ? "down" : "flat"}>
                        {m.ratingChange > 0 ? "+" : m.ratingChange < 0 ? "−" : "±"}
                        {Math.abs(m.ratingChange)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="arena-section" aria-labelledby="bests-title">
          <div className="arena-section__head">
            <h2 id="bests-title">Personal bests</h2>
          </div>
          {view.bests.length === 0 ? (
            <p className="arena-quiet">Finish a best run on a topic and your score and time are kept here, to beat next time.</p>
          ) : (
            <ul className="card arena-list">
              {view.bests.map((b) => (
                <li key={b.topicId}>
                  <Link href={`/arena/${b.subjectSlug}?mode=best#${b.topicSlug}` as Route}>
                    <span className="arena-list__main">
                      <b>{b.topicName}</b>
                      <small>
                        {b.subjectName} · {b.runs} {b.runs === 1 ? "run" : "runs"}
                      </small>
                    </span>
                    <span className="arena-list__score num">
                      {b.score}/{b.total}
                    </span>
                    <span className="arena-list__delta num" data-sign="flat">
                      {formatClock(b.ms)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="arena-fair" aria-label="How the Arena is fair">
        <p>
          <b>How it stays fair.</b> Each question starts with a few seconds of reading time before the clock runs. {BOT_NAME}&rsquo;s answers are decided before the match
          and pitched to your rating for that topic, so most matches are close. Questions come from the reviewed bank. There are no public leaderboards and no
          chat.
        </p>
      </aside>
    </section>
  );
}

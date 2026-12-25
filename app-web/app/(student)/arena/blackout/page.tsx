import { classLevelName } from "@/lib/domain/classes/labels";
import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { EmptyState } from "@/components/ui/empty-state";
import { BlackoutHub } from "@/features/arena/hub/blackout-hub";
import { weekLabel } from "@/lib/domain/arena/week";
import { arenaPlayer } from "@/lib/server/arena/access";
import { hubView } from "@/lib/server/arena/views";

export const metadata = { title: "Bring back the light — Mindspark" };
export const dynamic = "force-dynamic";

const MODE = { duel: "Battle", versus: "Two players", best: "Solo run", weekly: "Weekly set" } as const;

function daysLeft(end: string, now = new Date()): string {
  const days = Math.max(0, Math.round((Date.parse(`${end}T23:59:59+01:00`) - now.getTime()) / 86_400_000));
  return days === 0 ? "Ends tonight" : days === 1 ? "Ends tomorrow" : `${days} days left`;
}

export default async function BlackoutPage({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string }> }) {
  const [player, query] = await Promise.all([arenaPlayer(), searchParams]);
  if (!player) redirect("/onboarding");
  const view = hubView(player.profile);
  if (view.maps.length === 0) {
    return (
      <section className="page">
        <EmptyState title="The Arena opens when there are questions" description="None of your subjects has enough reviewed questions yet." actionLabel="Practise instead" actionHref="/practice" />
      </section>
    );
  }
  const mine = view.subjects.filter((s) => s.mine).length || view.maps.length;
  const weekly = view.subjects.slice(0, mine).filter((s) => s.hasWeekly);
  const done = weekly.filter((s) => s.weekly).length;

  return (
    <section className="bo bo-hub" data-theme="dark">
      <Link className="arena-back" href="/arena">
        <ArrowLeft size={16} weight="bold" aria-hidden="true" /> All worlds
      </Link>
      <BlackoutHub maps={view.maps} mine={mine} initialSubject={query.subject ?? view.recent[0]?.subjectId} initialTopic={query.topic} />

      <div className="bo-under">
        <section className="bo-week" aria-labelledby="week-title">
          <h2 id="week-title">This week&rsquo;s tournament</h2>
          <p>
            One set of twelve questions per subject, the same for every {classLevelName(player.profile.classLevel)} student on any laptop. Print your card and
            compare with your class.
          </p>
          <p className="bo-week__facts num">
            {weekLabel(view.week).split(" · ")[1]} · {daysLeft(view.week.end)} · {done} of {weekly.length} {weekly.length === 1 ? "card" : "cards"} done
          </p>
          <Link className="btn btn--secondary" href="/arena/weekly">
            This week&rsquo;s sets
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>
        </section>
        <section className="bo-recent" aria-labelledby="recent-title">
          <h2 id="recent-title">Your last matches</h2>
          {view.recent.length === 0 ? (
            <p>Nothing yet. Choose a city and take it back.</p>
          ) : (
            <ul>
              {view.recent.slice(0, 5).map((m) => (
                <li key={m.matchId}>
                  <Link href={`/arena/match/${m.matchId}/result` as Route}>
                    <span>
                      <b>{m.topicName ?? `${m.subjectName} weekly set`}</b>
                      <small>
                        {MODE[m.mode]} · {m.subjectName}
                      </small>
                    </span>
                    <span className="bo-recent__score num" data-outcome={m.outcome}>
                      {m.outcome ? { win: "Won", draw: "Draw", loss: "Lost" }[m.outcome] : `${m.score}/${m.total}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="bo-rules" aria-labelledby="rules-title">
          <h2 id="rules-title">How it stays fair</h2>
          <p>
            Every question gives you reading time before the clock starts. Blackout&rsquo;s answers are fixed before the match and pitched near your level. A wrong
            answer never costs you light, and every answer you give counts as practice. Only you see your rating.
          </p>
        </section>
      </div>
    </section>
  );
}

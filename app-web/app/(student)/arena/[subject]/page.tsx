import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Sword, Timer } from "@phosphor-icons/react/dist/ssr";
import { resolveSubjectSlug } from "@/lib/content/loader";
import { allSubtopicIds } from "@/lib/content/navigation";
import { BEST_SIZE, DUEL_SIZE } from "@/lib/domain/arena/match";
import { initialRating, practisedMastery, ratingBand, topicRating } from "@/lib/domain/arena/rating";
import { formatClock } from "@/lib/domain/arena/timing";
import { BOT_NAME, readArena } from "@/lib/domain/arena/types";
import { StartButton } from "@/features/arena/components/start-button";
import { arenaPlayer } from "@/lib/server/arena/access";
import { arenaSubject } from "@/lib/server/arena/bank";
import { topicRows } from "@/lib/server/arena/views";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Pick a topic — Arena — Mindspark" };
export const dynamic = "force-dynamic";

export default async function ArenaSubjectPage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ mode?: string }> }) {
  const [{ subject: slug }, { mode: rawMode }] = await Promise.all([params, searchParams]);
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const subject = resolveSubjectSlug(slug, player.profile.educationLevel);
  if (!subject) notFound();
  const mode = rawMode === "best" ? "best" : "duel";
  const arenaSubj = arenaSubject(subject, player.profile.classLevel);
  const rows = topicRows(arenaSubj, player.profile);
  const subjectMastery = practisedMastery(player.profile.mastery, allSubtopicIds(subject));
  const rating = readArena(player.profile.arena).ratings[subject.id]?.rating ?? initialRating(subjectMastery);

  return (
    <section className="page arena" style={{ ["--accent" as string]: subject.accentColor }}>
      <Link className="arena-back" href="/arena">
        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        Arena
      </Link>
      <header className="arena-head">
        <div>
          <span className="eyebrow">{subject.name}</span>
          <h1>Pick a topic</h1>
          <p>
            {mode === "duel"
              ? `${DUEL_SIZE} questions against ${BOT_NAME}. Its strength is set from your rating for the topic you pick, so the match should be close.`
              : `${BEST_SIZE} questions against the clock. Beat your own score first, then your time.`}
          </p>
        </div>
        <nav className="segmented arena-modes" aria-label="Kind of match">
          <Link className="segmented__btn" aria-current={mode === "duel" ? "page" : undefined} href={`/arena/${slug}?mode=duel` as Route}>
            <Sword size={16} weight="bold" aria-hidden="true" /> Duel
          </Link>
          <Link className="segmented__btn" aria-current={mode === "best" ? "page" : undefined} href={`/arena/${slug}?mode=best` as Route}>
            <Timer size={16} weight="bold" aria-hidden="true" /> Beat your best
          </Link>
        </nav>
      </header>

      {rows.length === 0 ? (
        <EmptyState title="No topics ready yet" description={`No ${subject.name} topic has enough reviewed questions for the Arena yet.`} actionLabel="Back to the Arena" actionHref="/arena" />
      ) : (
        <ol className="card arena-topics">
          <li className="arena-topics__head" aria-hidden="true">
            <span>Topic</span>
            <span>{mode === "duel" ? "Match level" : "Your best"}</span>
            <span />
          </li>
          {rows.map((row) => {
            const pitched = topicRating(rating, row.mastery, subjectMastery);
            return (
              <li key={row.id} id={row.slug} className="arena-topic">
                <div className="arena-topic__name">
                  <h2>{row.name}</h2>
                  <p>
                    {row.mastery.evidence === 0 ? (
                      "Not practised yet"
                    ) : (
                      <>
                        <span className="arena-meter" aria-hidden="true">
                          <i style={{ width: `${row.mastery.score}%` }} />
                        </span>
                        <span className="num">{row.mastery.score}%</span> mastery
                      </>
                    )}
                  </p>
                </div>
                <div className="arena-topic__stat">
                  {mode === "duel" ? (
                    <>
                      <span className="num">{pitched}</span>
                      <small>{ratingBand(pitched)}</small>
                    </>
                  ) : row.best ? (
                    <>
                      <span className="num">
                        {row.best.score}/{row.best.total} · {formatClock(row.best.ms)}
                      </span>
                      <small>Your best</small>
                    </>
                  ) : (
                    <>
                      <span>–</span>
                      <small>No run yet</small>
                    </>
                  )}
                </div>
                <StartButton
                  request={{ mode, subjectId: subject.id, topicId: row.id }}
                  variant={mode === "duel" ? "primary" : "secondary"}
                  size="sm"
                  label={mode === "duel" ? "Duel" : "Start run"}
                  ariaLabel={`${mode === "duel" ? "Duel" : "Start a best run"} on ${row.name}`}
                />
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

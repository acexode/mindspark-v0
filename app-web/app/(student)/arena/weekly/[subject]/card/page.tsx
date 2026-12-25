import { classLevelName } from "@/lib/domain/classes/labels";
import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Eye, EyeSlash, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { PrintButton } from "@/features/revision/components/print-button";
import { StartButton } from "@/features/arena/components/start-button";
import { resolveSubjectSlug } from "@/lib/content/loader";
import { formatClock } from "@/lib/domain/arena/timing";
import { readArena } from "@/lib/domain/arena/types";
import { lagosWeek, weekLabel, weeklyKey } from "@/lib/domain/arena/week";
import { arenaPlayer } from "@/lib/server/arena/access";

export const metadata = { title: "Weekly card — Arena — Mindspark" };
export const dynamic = "force-dynamic";

const LAGOS_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/**
 * The printable card for one week and subject. It carries no name: the student writes theirs by hand, so nothing
 * identifying is printed by the app. The rating is private and printed only if the student asks (`?rating=1`). It shows
 * the current week; a new week starts a new card.
 */
export default async function WeeklyCardPage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ rating?: string }> }) {
  const [{ subject: slug }, query] = await Promise.all([params, searchParams]);
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const subject = resolveSubjectSlug(slug, player.profile.educationLevel);
  if (!subject) notFound();
  const arena = readArena(player.profile.arena);
  const week = lagosWeek();
  const entry = arena.weekly[weeklyKey(week.id, subject.id)];
  const showRating = query.rating === "1";
  const rating = arena.ratings[subject.id];
  const base = `/arena/weekly/${slug}/card`;

  return (
    <section className="page arena arena-card-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <div className="arena-card-tools no-print">
        <Link className="arena-back" href="/arena/weekly">
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          Weekly tournament
        </Link>
        {entry && (
          <div className="arena-card-tools__right">
            {rating && (
              <Link className="btn btn--ghost btn--sm" href={(showRating ? base : `${base}?rating=1`) as Route} aria-pressed={showRating}>
                {showRating ? <EyeSlash size={16} weight="bold" aria-hidden="true" /> : <Eye size={16} weight="bold" aria-hidden="true" />}
                {showRating ? "Hide my rating" : "Show my rating on the card"}
              </Link>
            )}
            <PrintButton label="Print card" />
          </div>
        )}
      </div>

      {!entry ? (
        <div className="card arena-note">
          <p>
            You have not finished this week&rsquo;s {subject.name} set yet. Your card appears once you do.
          </p>
          <StartButton request={{ mode: "weekly", subjectId: subject.id }} label="Start the set" size="sm" />
        </div>
      ) : (
        <article className="arena-scorecard" aria-label="Weekly tournament card">
          <header className="arena-scorecard__head">
            <span className="arena-scorecard__brand">
              <Sparkle size={18} weight="fill" aria-hidden="true" /> Mindspark Arena
            </span>
            <span className="arena-scorecard__kind">Weekly tournament</span>
          </header>
          <div className="arena-scorecard__title">
            <h1>{subject.name}</h1>
            <p>
              {classLevelName(entry.classLevel)} · {weekLabel(week)}
            </p>
          </div>
          <div className="arena-scorecard__score">
            <b className="num">{entry.score}</b>
            <span className="num">of {entry.total}</span>
          </div>
          <dl className="arena-scorecard__facts">
            <div>
              <dt>Answer time</dt>
              <dd className="num">{formatClock(entry.ms)}</dd>
            </div>
            <div>
              <dt>Set code</dt>
              <dd className="num arena-scorecard__code">{entry.setCode}</dd>
            </div>
            <div>
              <dt>Taken</dt>
              <dd>{LAGOS_TIME.format(new Date(entry.at))}</dd>
            </div>
            {showRating && rating && (
              <div>
                <dt>{subject.name} rating</dt>
                <dd className="num">{rating.rating}</dd>
              </div>
            )}
          </dl>
          <div className="arena-scorecard__lines">
            <p>
              <span>Name</span>
              <i aria-hidden="true" />
            </p>
            <p>
              <span>Checked by</span>
              <i aria-hidden="true" />
            </p>
          </div>
          <footer className="arena-scorecard__foot">
            First finished attempt of the week. Cards with the same set code had the same {entry.total} questions. Wrong answers cost no marks.
          </footer>
        </article>
      )}
    </section>
  );
}

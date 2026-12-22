import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Printer, Robot, Trophy, User } from "@phosphor-icons/react/dist/ssr";
import { Pips, type PipState } from "@/features/arena/components/pips";
import { ResultReview } from "@/features/arena/components/result-review";
import { StartButton } from "@/features/arena/components/start-button";
import { formatClock, formatSeconds } from "@/lib/domain/arena/timing";
import { BOT_NAME } from "@/lib/domain/arena/types";
import { resultWords } from "@/lib/domain/arena/wording";
import { arenaPlayer } from "@/lib/server/arena/access";
import { getMatch } from "@/lib/server/arena/store";
import { lessonsToRevisit, resultTurns, scopeNames } from "@/lib/server/arena/views";

export const metadata = { title: "Arena result — Mindspark" };
export const dynamic = "force-dynamic";

export default async function ArenaResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const match = await getMatch(player.profileId, id);
  if (!match) notFound();
  if (!match.submittedAt || !match.result) redirect(`/arena/match/${id}`);

  const r = match.result;
  const names = scopeNames(match);
  const words = resultWords(match.mode, r, BOT_NAME);
  const turns = resultTurns(match);
  const lessons = lessonsToRevisit(turns);
  const answered = turns.filter((t) => !t.timedOut);
  const mine: PipState[] = turns.map((t) => (t.timedOut ? "blank" : t.correct ? "right" : "wrong"));
  const theirs: PipState[] | null = match.bot ? match.bot.turns.map((b) => (b.correct ? "right" : "wrong")) : null;
  const rematch =
    match.mode === "weekly" ? { mode: "weekly" as const, subjectId: match.subjectId } : { mode: match.mode, subjectId: match.subjectId, topicId: match.topicId! };

  return (
    <section className="page arena" style={{ ["--accent" as string]: names.accent }}>
      <Link className="arena-back" href={match.mode === "weekly" ? "/arena/weekly" : (`/arena/${names.subjectSlug}?mode=${match.mode}` as Route)}>
        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        {match.mode === "weekly" ? "Weekly tournament" : names.subjectName}
      </Link>

      <div className="arena-hero arena-result" data-tone={words.tone}>
        <div className="arena-result__main">
          <span className="arena-hero__label">
            {match.mode === "duel" ? "Duel" : match.mode === "best" ? "Beat your best" : "Weekly tournament"} · {names.topicName ?? `${names.subjectName}, ${match.classLevel}`}
          </span>
          <h1 className="arena-result__title">
            {words.tone === "good" && match.mode !== "duel" && <Trophy size={30} weight="duotone" aria-hidden="true" />}
            {words.title}
          </h1>
          {words.line && <p className="arena-result__line">{words.line}</p>}
        </div>

        {!r.abandoned && (
          <div className="arena-result__rows">
            <div className="arena-result__row">
              <span className="arena-side__avatar" aria-hidden="true">
                <User size={16} weight="bold" />
              </span>
              <span className="arena-result__who">You</span>
              <Pips states={mine} label="Your answers" />
              <b className="num">{r.score}</b>
            </div>
            {theirs && (
              <div className="arena-result__row">
                <span className="arena-side__avatar arena-side__avatar--bot" aria-hidden="true">
                  <Robot size={16} weight="bold" />
                </span>
                <span className="arena-result__who">{BOT_NAME}</span>
                <Pips states={theirs} label={`${BOT_NAME}'s answers`} />
                <b className="num">{r.opponentScore}</b>
              </div>
            )}
          </div>
        )}

        <dl className="arena-stats">
          <div>
            <dt>Right</dt>
            <dd className="num">
              {r.score}
              <small> of {r.total}</small>
            </dd>
          </div>
          <div>
            <dt>Answer time</dt>
            <dd className="num">{formatClock(r.ms)}</dd>
          </div>
          <div>
            <dt>Per question</dt>
            <dd className="num">{answered.length ? formatSeconds(answered.reduce((n, t) => n + t.ms, 0) / answered.length) : "–"}</dd>
          </div>
          {match.mode === "duel" && r.ratingAfter !== undefined && (
            <div>
              <dt>Rating</dt>
              <dd className="num">{r.ratingAfter}</dd>
            </div>
          )}
        </dl>

        <div className="arena-result__actions">
          <StartButton request={rematch} variant="on-ink" label={match.mode === "duel" ? "Rematch" : match.mode === "best" ? "Run it again" : "Practice run"} />
          {match.mode === "weekly" && (
            <Link className="btn btn--secondary arena-btn-ghost-ink" href={`/arena/weekly/${names.subjectSlug}/card` as Route}>
              <Printer size={18} weight="bold" aria-hidden="true" />
              Your card
            </Link>
          )}
          <Link className="btn btn--secondary arena-btn-ghost-ink" href="/arena">
            Arena home
          </Link>
        </div>
      </div>

      {lessons.length > 0 && (
        <section className="arena-section" aria-labelledby="revisit-title">
          <div className="arena-section__head">
            <h2 id="revisit-title">Lessons to revisit</h2>
            <p>Where the missed questions came from</p>
          </div>
          <ul className="arena-lessons">
            {lessons.map((l) => (
              <li key={l.href}>
                <Link href={l.href as Route} className="arena-lesson">
                  <span>{l.name}</span>
                  <small className="num">{l.missed === 1 ? "1 missed" : `${l.missed} missed`}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {turns.length > 0 && (
        <section className="arena-section" aria-labelledby="review-title">
          <div className="arena-section__head">
            <h2 id="review-title">Go over these</h2>
            <p>{turns.length - turns.filter((t) => t.correct).length === 0 ? "" : "Each answer counted as practice, once"}</p>
          </div>
          <ResultReview turns={turns} />
        </section>
      )}
    </section>
  );
}

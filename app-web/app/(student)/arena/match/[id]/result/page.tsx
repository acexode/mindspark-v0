import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Printer } from "@phosphor-icons/react/dist/ssr";
import { Pips, type PipState } from "@/features/arena/components/pips";
import { ResultReview } from "@/features/arena/components/result-review";
import { CityStage } from "@/features/arena/scene/city-stage";
import { StartButton } from "@/features/arena/components/start-button";
import { lightFront } from "@/lib/domain/arena/light";
import { formatClock, formatSeconds } from "@/lib/domain/arena/timing";
import { BOT_NAME } from "@/lib/domain/arena/types";
import { resultWords } from "@/lib/domain/arena/wording";
import { arenaPlayer } from "@/lib/server/arena/access";
import { matchCity } from "@/lib/server/arena/maps";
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
  const mine: PipState[] = match.turns.map((t) => (t.timedOut || (t.versus && !t.versus.a) ? "blank" : t.correct ? "right" : "wrong"));
  const theirs: PipState[] | null = match.bot ? match.bot.turns.map((b) => (b.correct ? "right" : "wrong")) : null;
  const versus = match.mode === "versus";
  const them: PipState[] | null = versus ? match.turns.map((t) => (!t.versus?.b ? "blank" : t.versus.bRight ? "right" : "wrong")) : theirs;
  const rematch =
    match.mode === "weekly" ? { mode: "weekly" as const, subjectId: match.subjectId } : { mode: match.mode, subjectId: match.subjectId, topicId: match.topicId! };
  const map = `/arena/blackout?subject=${names.subjectSlug}${names.topicSlug ? `&topic=${names.topicSlug}` : ""}`;
  const solo = match.mode === "best" || match.mode === "weekly";
  const front = solo ? lightFront(r.score, 0, { total: r.total }) : r.outcome === "win" ? 1.08 : lightFront(r.light ?? r.score, r.opponentLight ?? r.opponentScore ?? 0);
  const sideName = versus ? "Player 1" : "You";

  return (
    <section className="page arena" style={{ ["--accent" as string]: names.accent }}>
      <Link className="arena-back" href={(match.mode === "weekly" ? "/arena/weekly" : map) as Route}>
        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        {match.mode === "weekly" ? "Weekly tournament" : `${names.subjectName} map`}
      </Link>

      <div className="bo bo-report" data-theme="dark">
        <div className="bo-report__view">
          <CityStage cityId={matchCity(match).id} versus={versus} still moon={false} horizon={0.6} front={front} storm={solo || r.outcome === "win" ? 0 : 1} />
          <div className="bo-report__title">
            <h1>{words.title}</h1>
            {words.line && <p>{words.line}</p>}
          </div>
        </div>
        <div className="bo-report__body">
          {!r.abandoned && (
            <div className="bo-report__rows">
              <div className="bo-report__row">
                <span>{sideName}</span>
                <Pips states={mine} label={`${versus ? "Player 1's" : "Your"} answers`} />
                <b className="num">
                  {r.light ?? r.score} <small>{r.light !== undefined ? "light" : `of ${r.total}`}</small>
                </b>
              </div>
              {them && (
                <div className="bo-report__row" data-side={versus ? "rival" : "them"}>
                  <span>{versus ? "Player 2" : BOT_NAME}</span>
                  <Pips states={them} label={`${versus ? "Player 2" : BOT_NAME}'s answers`} />
                  <b className="num">
                    {r.opponentLight ?? r.opponentScore} {r.opponentLight !== undefined && <small>light</small>}
                  </b>
                </div>
              )}
            </div>
          )}
          {!versus && (
            <dl className="bo-report__facts">
              <div>
                <dt>Right</dt>
                <dd className="num">
                  {r.score} of {r.total}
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
              {r.cityAfter !== undefined && (
                <div>
                  <dt>{matchCity(match).name} on your map</dt>
                  <dd className="num">{r.cityAfter}% lit</dd>
                </div>
              )}
            </dl>
          )}
          <div className="bo-report__actions">
            <StartButton request={rematch} label={match.mode === "best" ? "Run it again" : match.mode === "weekly" ? "Practice run" : "Rematch"} />
            {match.mode === "weekly" && (
              <Link className="btn btn--secondary" href={`/arena/weekly/${names.subjectSlug}/card` as Route}>
                <Printer size={18} weight="bold" aria-hidden="true" />
                Your card
              </Link>
            )}
            <Link className="btn btn--secondary" href={map as Route}>
              See the map
            </Link>
          </div>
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
            <p>{turns.length - turns.filter((t) => t.correct).length === 0 ? "" : versus ? "Nothing here was recorded" : "Each answer counted as practice, once"}</p>
          </div>
          <ResultReview turns={turns} />
        </section>
      )}
    </section>
  );
}

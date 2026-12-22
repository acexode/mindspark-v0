import { notFound, redirect } from "next/navigation";
import { MatchPlayer, type OpponentSetup } from "@/features/arena/components/match-player";
import { ExpiredMatch } from "@/features/arena/components/expired-match";
import type { PipState } from "@/features/arena/components/pips";
import { lagosWeek, weekLabel } from "@/lib/domain/arena/week";
import { BOT_NAME, readArena } from "@/lib/domain/arena/types";
import { arenaPlayer } from "@/lib/server/arena/access";
import { getMatch } from "@/lib/server/arena/store";
import { scopeNames } from "@/lib/server/arena/views";

export const metadata = { title: "Arena match — Mindspark" };
export const dynamic = "force-dynamic";

const MODE_LABEL = { duel: "Duel", best: "Beat your best", weekly: "Weekly tournament" } as const;

export default async function ArenaMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const match = await getMatch(player.profileId, id);
  if (!match) notFound();
  if (match.submittedAt) redirect(`/arena/match/${id}/result`);

  const names = scopeNames(match);
  const expired = Date.now() > Date.parse(match.deadline);
  const history: PipState[] = match.turns.map((t) => (!t.closedAt ? "waiting" : t.timedOut ? "blank" : t.correct ? "right" : "wrong"));
  const botHistory: PipState[] = match.turns.map((t, i) => (t.closedAt && match.bot ? (match.bot.turns[i]!.correct ? "right" : "wrong") : "waiting"));

  let opponent: OpponentSetup;
  if (match.mode === "duel" && match.bot) opponent = { kind: "bot", name: BOT_NAME, rating: match.bot.rating };
  else if (match.mode === "weekly") opponent = { kind: "weekly", week: weekLabel(lagosWeek(new Date(match.startedAt))).split(" · ")[0]!, setCode: match.setCode ?? "" };
  else {
    const best = match.topicId ? readArena(player.profile.arena).bests[match.topicId] : undefined;
    opponent = best ? { kind: "best", score: best.score, total: best.total, ms: best.ms } : { kind: "first-run" };
  }

  return (
    <section className="page arena arena--match" style={{ ["--accent" as string]: names.accent }}>
      <header className="arena-match-head">
        <span className="eyebrow">
          {MODE_LABEL[match.mode]} · {names.subjectName}
        </span>
        <h1>{match.mode === "weekly" ? `${names.subjectName}, ${match.classLevel} set` : names.topicName}</h1>
      </header>
      {expired ? (
        <ExpiredMatch matchId={match.id} />
      ) : (
        <MatchPlayer matchId={match.id} total={match.turns.length} opponent={opponent} youRating={match.playerRating} history={history} botHistory={botHistory} />
      )}
    </section>
  );
}

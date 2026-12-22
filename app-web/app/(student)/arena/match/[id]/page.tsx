import { notFound, redirect } from "next/navigation";
import { Battle } from "@/features/arena/battle/battle";
import type { BattleSetup } from "@/features/arena/battle/types";
import type { PipState } from "@/features/arena/components/pips";
import { ExpiredMatch } from "@/features/arena/components/expired-match";
import { formatClock } from "@/lib/domain/arena/timing";
import { readArena, type ArenaMatch, type StartRequest } from "@/lib/domain/arena/types";
import { arenaPlayer } from "@/lib/server/arena/access";
import { matchCity } from "@/lib/server/arena/maps";
import { battleState } from "@/lib/server/arena/play";
import { getMatch } from "@/lib/server/arena/store";
import { scopeNames } from "@/lib/server/arena/views";

export const metadata = { title: "Arena match — Mindspark" };
export const dynamic = "force-dynamic";

/** The same match again, for the Rematch button. */
function again(match: ArenaMatch): StartRequest {
  return match.mode === "weekly" ? { mode: "weekly", subjectId: match.subjectId } : { mode: match.mode, subjectId: match.subjectId, topicId: match.topicId! };
}

export default async function ArenaMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const match = await getMatch(player.profileId, id);
  if (!match) notFound();
  if (!match.submittedAt && Date.now() > Date.parse(match.deadline)) {
    return (
      <section className="page arena">
        <ExpiredMatch matchId={match.id} />
      </section>
    );
  }

  const names = scopeNames(match);
  const best = match.mode === "best" && match.topicId ? readArena(player.profile.arena).bests[match.topicId] : undefined;
  const mine: PipState[] = match.turns.map((t) => (!t.closedAt ? "waiting" : t.timedOut ? "blank" : t.correct ? "right" : "wrong"));
  const theirs: PipState[] = match.turns.map((t, i) => {
    if (!t.closedAt) return "waiting";
    if (t.versus) return !t.versus.b ? "blank" : t.versus.bRight ? "right" : "wrong";
    return match.bot?.turns[i]?.correct ? "right" : "wrong";
  });
  const city = matchCity(match);
  const setup: BattleSetup = {
    matchId: match.id,
    mode: match.mode,
    city: { id: city.id, name: city.name },
    subjectName: names.subjectName,
    topicName: names.topicName,
    mapHref: match.mode === "weekly" ? "/arena/weekly" : `/arena/blackout?subject=${names.subjectSlug}&topic=${names.topicSlug}`,
    total: match.turns.length,
    ratings: match.bot ? { you: match.playerRating ?? match.bot.rating, them: match.bot.rating } : undefined,
    target: best ? `${best.score} of ${best.total} in ${formatClock(best.ms)}` : match.mode === "weekly" ? `Set ${match.setCode}` : undefined,
    underWay: !match.submittedAt && match.turns.some((t) => t.shownAt),
    mine,
    theirs,
    state: battleState(match),
    worths: match.turns.map((t) => t.worth ?? 1),
  };
  // A finished match still renders here, because the last action refreshes this page while the ending is on screen;
  // opened afresh, it goes on to the result. A rematch is a new match at a new address, so everything on screen starts again.
  return <Battle key={match.id} setup={setup} rematch={again(match)} finished={Boolean(match.submittedAt)} />;
}

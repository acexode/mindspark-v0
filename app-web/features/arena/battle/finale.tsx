"use client";

import Link from "next/link";
import type { Route } from "next";
import { StartButton } from "@/features/arena/components/start-button";
import { formatClock } from "@/lib/domain/arena/timing";
import type { MatchResult, StartRequest } from "@/lib/domain/arena/types";
import type { BattleSetup } from "./types";

interface Words {
  shout: string;
  line: string;
}

function words({ mode, city }: BattleSetup, r: MatchResult): Words {
  const [you, them] = [r.light ?? r.score, r.opponentLight ?? 0];
  if (mode === "versus") {
    if (r.outcome === "draw") return { shout: "Share the light", line: `${you} each. Nobody takes ${city.name} tonight.` };
    return { shout: `Player ${r.outcome === "win" ? 1 : 2} lights ${city.name}`, line: `${Math.max(you, them)} light to ${Math.min(you, them)}.` };
  }
  if (mode === "duel") {
    if (r.outcome === "win") {
      const now = r.cityAfter ?? 0;
      const rest = now >= 100 ? `Power is fully restored to ${city.name}.` : `${city.name} is ${now}% lit${now >= 50 ? ". One more good win finishes the job" : " and it stays that way"}.`;
      return { shout: "Up NEPA!", line: `${you} light to ${them}${you === them ? ", and you were quicker" : ""}. ${rest}` };
    }
    if (r.outcome === "draw") return { shout: "The line held", line: `${you} light each. Blackout did not get through.` };
    return { shout: `Blackout holds ${city.name}`, line: `${them} light to ${you}. ${r.score > 0 ? "What you lit stays on your map, and you" : "You"} can try again now.` };
  }
  return { shout: r.score === r.total ? "Up NEPA!" : `${r.score} of ${r.total} lit`, line: `In ${formatClock(r.ms)}.${r.newBest && r.previousBest ? " A new personal best." : r.counted ? " This is the score on your card for the week." : ""}` };
}

/** The end of a match, over the city it was fought for. */
export function Finale({ setup, result, rematch }: { setup: BattleSetup; result: MatchResult; rematch: StartRequest }) {
  const { shout, line } = words(setup, result);
  const good = setup.mode === "versus" || result.outcome === "win" || (!result.outcome && result.score === result.total);
  const missed = result.total - result.score;
  const change = result.ratingAfter !== undefined && result.ratingBefore !== undefined ? result.ratingAfter - result.ratingBefore : null;
  return (
    <div className="bo-finale" data-good={good || undefined} role="status">
      <h1>{shout}</h1>
      <p>{line}</p>
      {result.cityAfter !== undefined && setup.mode !== "versus" && (
        <div className="bo-finale__city">
          <span>{setup.city.name}</span>
          <span className="bo-meter" aria-hidden="true">
            <i style={{ width: `${result.cityAfter}%`, ["--from" as string]: `${result.cityBefore ?? 0}%` }} />
          </span>
          <span className="num">{result.cityAfter}% lit</span>
        </div>
      )}
      {change !== null && (
        <p className="bo-finale__rating num">
          Rating {result.ratingAfter} <b data-up={change > 0 || undefined}>{change === 0 ? "no change" : `${change > 0 ? "+" : "−"}${Math.abs(change)}`}</b>
        </p>
      )}
      <div className="bo-finale__actions">
        <Link className="btn btn--primary btn--lg" href={setup.mapHref as Route}>
          {setup.mode === "weekly" ? "This week’s sets" : "See the map"}
        </Link>
        <StartButton request={rematch} variant="secondary" size="lg" label={setup.mode === "duel" || setup.mode === "versus" ? "Rematch" : "Run it again"} />
        <Link className="btn btn--ghost btn--lg" href={`/arena/match/${setup.matchId}/result` as Route}>
          {setup.mode === "versus" ? "Go over the answers" : missed === 0 ? "Match report" : missed === 1 ? "Go over the one you missed" : `Go over the ${missed} you missed`}
        </Link>
      </div>
    </div>
  );
}

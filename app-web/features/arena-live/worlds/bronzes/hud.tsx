"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { DEPTHS, isLastDive, PIECES, worthOf, type BronzesGame, type Dive } from "@/lib/domain/arena-live/worlds/bronzes";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../meta";

const { teams } = WORLDS.bronzes;

/** A crew in one sentence, for anyone who cannot see where its lamp is. */
function inWords(name: string, dive: Dive): string {
  const net = dive.net.length ? `net worth ${worthOf(dive.net)} (${dive.net.map((b) => PIECES[b.id].name).join(", ")})` : "net empty";
  return `${name}: ${worthOf(dive.home)} home, depth ${dive.depth} of ${DEPTHS}, ${net}.`;
}

/** How long a net takes to reach the boat in the scene, so the tally goes up as it lands and not before. */
const RISES_MS = 2_700;
const LIFTS_MS = 2_100;

function Tally({ home, afterLift }: { home: number; afterLift: boolean }) {
  const [shown, setShown] = useState(home);
  useEffect(() => {
    if (home === shown) return;
    const still = document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setShown(home), home < shown || still ? 0 : RISES_MS + (afterLift ? LIFTS_MS : 0));
    return () => window.clearTimeout(timer);
  }, [home, shown, afterLift]);
  return (
    <b className="num" aria-hidden="true" key={shown}>
      {shown}
    </b>
  );
}

/**
 * The sounding line down the side of the scene, knotted at every depth, and each crew's tally in the sky over its own
 * boat. Both are placed with the same shares as the scene (see layout.ts and bronzes.css).
 */
export function Soundings({ view }: { view: LiveView }) {
  const game = view.game as BronzesGame | null;
  if (!game || view.status === "over") return null;
  const best = Math.max(1, ...view.scores.map((s) => s.score));
  return (
    <div className="bz-hud" style={{ "--n": view.teamCount } as CSSProperties}>
      <ol className="bz-tally" aria-label="Crews">
        {game.dives.map((dive, i) => (
          <li key={i} data-team={i} data-mine={i === view.myTeam || undefined} data-first={view.scores[i]?.score === best || undefined}>
            <span className="sr-only">{inWords(teams[i]!, dive)}</span>
            <span aria-hidden="true">{teams[i]}</span>
            <Tally home={worthOf(dive.home)} afterLift={isLastDive(view.round) && view.round?.phase === "reveal"} />
          </li>
        ))}
      </ol>
      <div className="bz-line" aria-hidden="true">
        {Array.from({ length: DEPTHS }, (_, i) => (
          <span key={i} style={{ "--d": i + 1 } as CSSProperties} data-here={game.dives[view.myTeam]?.depth === i + 1 || undefined} className="num">
            {i + 1}
          </span>
        ))}
        {game.dives.map((dive, i) => (
          <i key={i} data-team={i} style={{ "--d": dive.depth, "--k": game.dives.slice(0, i).filter((d) => d.depth === dive.depth).length } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

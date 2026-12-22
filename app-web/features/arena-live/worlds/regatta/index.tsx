"use client";

import { Lightning, Waves } from "@phosphor-icons/react";
import { cue } from "@/features/arena-sound/player";
import { RIVER_M, SUNSET_MS, type RegattaGame } from "@/lib/domain/arena-live/worlds/regatta";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../meta";
import { isWatching } from "@/lib/domain/arena-live/screen";
import { isOurs, listed, type ChoiceProps, type WorldUi } from "../ui";
import { RegattaScene } from "./scene";

const { teams } = WORLDS.regatta;

/** The river from above, winding to the sea, with every canoe on it and the sun sinking at the far end. */
function River({ view, now }: { view: LiveView; now: number }) {
  const game = view.game as RegattaGame | null;
  const left = view.endsAt ? Math.max(0, Math.min(SUNSET_MS, view.endsAt - now)) : SUNSET_MS;
  const order = view.scores.map((s, i) => ({ ...s, i })).sort((a, b) => b.score - a.score);
  // The same curve the path is drawn with, so a canoe sits on the water.
  const at = (m: number) => {
    const k = Math.min(1, m / RIVER_M);
    return { x: 14 + k * 872, y: 26 + Math.sin(k * Math.PI * 5) * 9 };
  };
  const path = Array.from({ length: 61 }, (_, i) => at((i / 60) * RIVER_M));
  return (
    <div className="rg-hud">
      <svg viewBox="0 0 940 52" className="rg-river" aria-hidden="true">
        <path d={`M${path.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}`} />
        <circle className="rg-river__sun" cx="914" cy={26 + (1 - left / SUNSET_MS) * 16} r="13" />
        <rect className="rg-river__sea" x="890" y="34" width="50" height="18" />
        {game?.canoes.map((c, i) => {
          const p = at(c.m);
          return (
            <g key={i} style={{ transform: `translate(${p.x}px, ${p.y}px)` }} data-team={i}>
              <circle r={i === view.myTeam ? 9 : 6.5} />
            </g>
          );
        })}
      </svg>
      <ol className="rg-order" aria-label="Order on the water">
        {order.map((s) => (
          <li key={s.i} data-team={s.i} data-mine={s.i === view.myTeam || undefined}>
            <i aria-hidden="true" />
            {teams[s.i]}
            <span className="num">{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Steady or power: kept until it is changed, so nobody has to choose every time. */
function Stroke({ view, choose }: ChoiceProps) {
  const power = view.myChoice === "power";
  return (
    <div className="rg-stroke" role="group" aria-label="Your next stroke">
      <button type="button" aria-pressed={!power} onClick={() => choose("steady")}>
        <Waves size={18} weight="bold" aria-hidden="true" /> Steady stroke
      </button>
      <button type="button" aria-pressed={power} data-power onClick={() => choose("power")}>
        <Lightning size={18} weight="fill" aria-hidden="true" /> Power stroke <small>harder, twice as far</small>
        <kbd>P</kbd>
      </button>
    </div>
  );
}

export const regattaUi: WorldUi = {
  scene: (setup) => new RegattaScene(setup),
  tokens: {
    day1: "--rg-day-1", day2: "--rg-day-2", day3: "--rg-day-3", day4: "--rg-day-4",
    dusk1: "--rg-dusk-1", dusk2: "--rg-dusk-2", dusk3: "--rg-dusk-3", dusk4: "--rg-dusk-4",
    sun: "--rg-sun", sunHalo: "--rg-sun-halo", water1: "--rg-water-1", water2: "--rg-water-2", water3: "--rg-water-3",
    far: "--rg-far", near: "--rg-near", reed: "--rg-reed", lamp: "--rg-lamp", foam: "--rg-foam",
    wood: "--rg-wood", wood2: "--rg-wood-2", paddle: "--rg-paddle", cloth: "--rg-cloth",
  },
  Hud: River,
  Choice: Stroke,
  keys: (key, view) => (key === "p" ? (view.myChoice === "power" ? "steady" : "power") : null),
  ending: (view, won) => {
    const best = view.winners?.[0] ?? 0;
    const home = (view.scores[best]?.score ?? 0) >= RIVER_M;
    if (won) return { shout: "The river chose you", line: home ? "First to the sea. It will run past your town for a hundred years." : "The sun went down with nobody at the sea, and your canoe was the furthest along." };
    return { shout: `The river chose ${teams[best]}`, line: home ? "They reached the sea first. The river will ask again in a hundred years, or right now." : "The sun went down with them in front. It was still anyone’s river." };
  },
  verdict: (view) => {
    const first = view.winners ?? [];
    if (first.length > 1) return { shout: `${listed(first.map((t) => teams[t]!))}, side by side`, line: "Not a paddle between them. The river will have to run past both towns." };
    const home = (view.scores[first[0] ?? 0]?.score ?? 0) >= RIVER_M;
    return { shout: `The river chose ${teams[first[0] ?? 0]}`, line: home ? "First to the sea. It will run past their town for a hundred years." : "The sun went down with nobody at the sea, and their canoe was the furthest along." };
  },
  sound: (e, view) => {
    const all = isWatching(view);
    const mine = !all && e.team === view.myTeam;
    // Other canoes are heard further off, each from its own side.
    const far = { gain: mine ? 1 : all ? 0.6 : 0.3, pan: mine ? 0 : (e.team ?? 0) % 2 ? 0.6 : -0.6 };
    if (e.kind === "stroke") {
      if (e.spot?.includes("power")) cue("power", { ...far, big: mine });
      else cue(e.n % 2 ? "stroke1" : "stroke2", far);
      if (e.spot?.includes("drum")) cue("drum", { ...far, after: 0.12 });
    } else if (e.kind === "mark") cue("mark", { gain: isOurs(view, e.team) ? 1 : 0.45 });
  },
};

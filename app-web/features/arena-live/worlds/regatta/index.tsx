"use client";

import { Lightning, Waves } from "@phosphor-icons/react";
import { noise, tone } from "@/features/arena/scene/sound";
import { RIVER_M, SUNSET_MS, type RegattaGame } from "@/lib/domain/arena-live/worlds/regatta";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../meta";
import type { ChoiceProps, WorldUi } from "../ui";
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

const drum = (at: number, volume = 0.5) => {
  tone(150, at, 0.22, volume, "sine", 58);
  noise(at, 0.05, volume * 0.5, "bandpass", 900, 500);
};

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
  sound: (e, view) => {
    const mine = e.team === view.myTeam;
    if (e.kind === "stroke") {
      noise(0, 0.35, mine ? 0.4 : 0.12, "bandpass", 1_400, 380);
      if (e.spot?.includes("drum")) [0, 0.16, 0.32].forEach((at, i) => drum(at, (mine ? 0.6 : 0.2) - i * 0.08));
      else if (mine) drum(0, 0.45);
    } else if (e.kind === "lead" && mine) [392, 523, 659].forEach((f, i) => tone(f, i * 0.08, 0.35, 0.18, "triangle"));
    else if (e.kind === "over") {
      [0, 0.18, 0.36, 0.54, 0.63, 0.72, 0.9].forEach((at) => drum(at, 0.6));
      [262, 330, 392, 523, 659].forEach((f, i) => tone(f, 0.9 + i * 0.1, 1.3, 0.2, "triangle"));
    }
  },
};

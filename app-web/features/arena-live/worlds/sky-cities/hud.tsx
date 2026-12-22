"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Sun } from "@phosphor-icons/react";
import { prefersStill } from "@/features/arena/scene/city-stage";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { CITIES, isEclipse, ROUNDS, type SkyGame } from "@/lib/domain/arena-live/worlds/sky-cities";
import { NARROW, placeOf, WIDE, type Spot } from "./layout";
import { actAt, actsOf, endOf, sayRound, shineAt, talliesOf, type Act } from "./timeline";

/** A place in the sky for the stylesheet, on a wide screen and on a phone. */
function hang(wide: Spot, narrow: Spot): CSSProperties {
  return { "--x": wide.x, "--y": wide.y, "--s": wide.s, "--nx": narrow.x, "--ny": narrow.y, "--ns": narrow.s } as CSSProperties;
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** One mark for each round, standing round the sun and burning out in turn; the two eclipses are black. */
function Dial({ index, over }: { index: number; over: boolean }) {
  return (
    <svg className="sc-dial" viewBox="-50 -50 100 100" aria-hidden="true">
      {Array.from({ length: ROUNDS }, (_, i) => {
        const [a, b] = [(i / ROUNDS) * 360 - 90 + 4, ((i + 1) / ROUNDS) * 360 - 90 - 4].map((d) => (d * Math.PI) / 180) as [number, number];
        const mid = (a + b) / 2;
        const state = over || i < index ? "spent" : i === index ? "now" : "ahead";
        return (
          <g key={i} data-state={state}>
            <path d={`M${Math.cos(a) * 45} ${Math.sin(a) * 45}A45 45 0 0 1 ${Math.cos(b) * 45} ${Math.sin(b) * 45}`} />
            {isEclipse(i) && <circle cx={Math.cos(mid) * 45} cy={Math.sin(mid) * 45} r="4.6" />}
          </g>
        );
      })}
    </svg>
  );
}

function caption(act: Act | null, view: LiveView): string | null {
  if (act?.kind === "shields") return "Shields go up";
  if (act?.kind === "beams") return `${CITIES[act.team]} fires`;
  if (act?.kind === "mend") return "The workshops relight";
  const { round, status } = view;
  if (!round || status === "over") return null;
  const coming = round.phase === "reveal" ? round.index + 1 : round.index;
  if (coming >= round.total) return null;
  if (isEclipse(coming)) return round.phase === "reveal" ? "Eclipse next: it counts double" : "Eclipse: this round counts double";
  if (coming === round.total - 1) return round.phase === "reveal" ? "One more round before it goes out" : "The last of the light";
  return null;
}

/** Each city's light, hung under the city itself, with the reasons it moved; and the rounds left, round the sun. */
export function SkyHud({ view, now }: { view: LiveView; now: number }) {
  const game = view.game as SkyGame | null;
  // With no movement wanted the scene shows the round in one picture, so the numbers are final at once too.
  const [still, setStill] = useState(false);
  useEffect(() => setStill(prefersStill()), []);
  if (!game) return null;
  const { last } = game;
  const acts = last ? actsOf(last) : [];
  const ms = last && !still ? now - last.at : Infinity;
  const playing = ms < endOf(acts);
  const teams = view.teamCount;
  const [wide, narrow] = [WIDE[teams]!, NARROW[teams]!];
  const shine = game.shine.map((n, team) => (last && playing ? shineAt(last, acts, team, ms) : n));
  // Nobody is brightest while they are all level.
  const best = shine.every((n) => n === shine[0]) ? Infinity : Math.max(...shine);
  const over = view.status === "over";
  const telling = last && !over && (playing || view.round?.phase === "reveal");
  const words = caption(playing ? actAt(acts, ms) : null, view);
  return (
    <div className="sc-hud" data-playing={playing || undefined} data-teams={teams}>
      <div className="sc-sun" style={hang(wide.sun, narrow.sun)}>
        <Dial index={view.round?.index ?? 0} over={over} />
        {words && (
          <p key={words} data-eclipse={!playing && words.toLowerCase().includes("eclipse") ? true : undefined}>
            {words}
          </p>
        )}
      </div>
      <ol className="sc-cities" aria-label="Light in each city">
        {shine.map((n, team) => {
          const place = placeOf(team, view.myTeam, teams);
          const why = telling ? talliesOf(last, acts, team, ms) : [];
          return (
            <li key={team} style={hang(wide.cities[place]!, narrow.cities[place]!)} data-team={team} data-place={place} data-inward={(wide.cities[place]!.x > 0.55 && wide.cities[place]!.x < 0.75) || undefined} data-narrow-inward={narrow.cities[place]!.x > 0.5 || undefined} data-mine={team === view.myTeam || undefined} data-dark={n <= 0 || undefined}>
              <span className="sc-shine num">
                {n > 0 ? n : "Dark"}
                {n === best && n > 0 && <Sun size={15} weight="fill" aria-label="Brightest" />}
              </span>
              <span className="sc-name">
                {CITIES[team]}
                {team === view.myTeam && <small>your city</small>}
              </span>
              {why.length > 0 && (
                <ul className="sc-why num" aria-hidden="true">
                  {why.map((t) => (
                    <li key={`${t.why}${t.by ?? ""}`} data-team={t.by} data-loss={t.amount < 0 || undefined}>
                      <b>{signed(t.amount)}</b> {t.why}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status">
        {telling && !playing ? `${last.double ? "Eclipse: everything counted double. " : ""}${last.before.map((_, team) => sayRound(last, team)).join(" ")}` : ""}
      </p>
    </div>
  );
}

import type { CSSProperties } from "react";
import { Sun, Wind } from "@phosphor-icons/react";
import { DAY_MS, STORM_EVERY_MS, type GreenWallGame } from "@/lib/domain/arena-live/worlds/green-wall";
import { landOf, lonely } from "@/lib/domain/arena-live/worlds/green-wall-aim";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { isWatching } from "@/lib/domain/arena-live/screen";
import { WORLDS } from "../meta";

const { teams } = WORLDS["green-wall"];
/** How long the storm takes to cross and be spoken of. */
const AFTER_MS = 7_500;
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/**
 * The words that go with the skyline the scene draws: under each forest on the horizon, whose it is and how much land
 * it stands for; on the left the daylight that is left, on the right the wind.
 */
export function Skyline({ view, now }: { view: LiveView; now: number }) {
  const left = view.endsAt ? Math.max(0, Math.min(DAY_MS, view.endsAt - now)) : DAY_MS;
  const best = Math.max(...view.scores.map((s) => s.score));
  return (
    <div className="gw-hud" data-over={view.status === "over" || undefined}>
      <p className="gw-day">
        <Sun size={20} weight="fill" aria-hidden="true" />
        <b className="num">{clock(left)}</b>
        <span>of daylight left</span>
      </p>
      <ol className="gw-skyline" aria-label="Patches each village holds" style={{ "--n": view.scores.length } as CSSProperties}>
        {view.scores.map((s, i) => (
          <li key={i} data-team={i} data-mine={i === view.myTeam || undefined} data-front={(s.score === best && best > 1) || undefined}>
            <b className="num" key={s.score}>
              {s.score}
            </b>
            <span>{teams[i]}</span>
            <span className="sr-only">
              {i === view.myTeam ? ", your village" : ""}, {s.label}
            </span>
          </li>
        ))}
      </ol>
      <Weathervane view={view} now={now} />
    </div>
  );
}

/** When the next storm is due, where it is coming from, and what the last one took. */
function Weathervane({ view, now }: { view: LiveView; now: number }) {
  const game = view.game as GreenWallGame | null;
  if (!game || view.status === "over") return <p className="gw-wind" />;
  const { storm, last } = game;
  const all = isWatching(view);
  if (last && now - last.at < AFTER_MS) {
    const mine = last.lost.filter((l) => all || l.team === view.myTeam).length;
    return (
      <p className="gw-wind" data-state="after">
        <Wind size={20} weight="bold" aria-hidden="true" />
        <b>Sandstorm</b>
        <span>{last.lost.length === 0 ? "everything held" : mine === 0 ? "yours all held" : all ? (mine === 1 ? "took 1 patch" : `took ${mine} patches`) : `took ${mine} of yours`}</span>
      </p>
    );
  }
  if (!storm) {
    return (
      <p className="gw-wind">
        <Wind size={20} weight="bold" aria-hidden="true" />
        <b>No more storms</b>
        <span>before sunset</span>
      </p>
    );
  }
  const seconds = Math.max(0, Math.ceil((storm.at - now) / 1000));
  if (!storm.warned) {
    return (
      <p className="gw-wind" style={{ "--due": Math.min(1, (storm.at - now) / STORM_EVERY_MS) } as CSSProperties}>
        <Wind size={20} weight="bold" aria-hidden="true" />
        <b className="num">{seconds} s</b>
        <span>to the next storm</span>
      </p>
    );
  }
  const land = landOf(game.tiles);
  const alone = game.tiles.filter((t) => (all ? t.team !== undefined : t.team === view.myTeam) && lonely(land, t)).length;
  return (
    <p className="gw-wind" data-state="warning" data-from={storm.from}>
      <Wind size={20} weight="bold" aria-hidden="true" />
      <b className="num">Storm in {seconds}</b>
      <span>{all ? (alone === 0 ? "every patch is safe" : alone === 1 ? "1 patch is alone" : `${alone} patches are alone`) : alone === 0 ? "yours are all safe" : alone === 1 ? "1 of yours is alone" : `${alone} of yours are alone`}</span>
    </p>
  );
}

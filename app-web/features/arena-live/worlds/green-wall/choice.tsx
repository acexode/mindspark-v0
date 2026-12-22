"use client";

import { useEffect, useRef } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Drop, Plant, Sword, WarningCircle } from "@phosphor-icons/react";
import type { GreenWallGame, Patch } from "@/lib/domain/arena-live/worlds/green-wall";
import { friends, landOf, ranked, SPRING, stepAim, wayTo, type Land, type Way } from "@/lib/domain/arena-live/worlds/green-wall-aim";
import { WORLDS } from "../meta";
import type { ChoiceProps } from "../ui";

const ARROWS: Record<string, Way> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const { teams } = WORLDS["green-wall"];

function what(t: Patch, team: number): string {
  const rival = t.team !== undefined && t.team !== team;
  const kind = t.ground === "water" ? "water hole" : "patch";
  if (rival) return `${teams[t.team!]} ${kind}`;
  if (t.team === team) return `Your trampled ${kind}`;
  return t.ground === "water" ? "Water hole" : "Open sand";
}

/** What planting here would mean, in a few words. */
function meaning(land: Land, t: Patch, team: number): string {
  if (t.team === team) return "One right answer mends it";
  if (t.team !== undefined) return t.hurt ? "Trampled: one more and it is yours" : "Takes two right answers";
  const beside = friends(land, t.id, team);
  const safe = beside > 1 ? "safe in a storm" : "alone for now";
  return t.ground === "water" ? `Counts as ${SPRING}, ${safe}` : `Beside ${beside} of yours, ${safe}`;
}

/**
 * Where the next right answer goes. The map can be clicked; this is the same choice without a mouse: the arrow keys
 * move the aim across the land, and the list has every place in words.
 */
export function Aim({ view, choose }: ChoiceProps) {
  const game = view.game as GreenWallGame;
  const team = view.myTeam;
  const land = landOf(game.tiles);
  const all = ranked(land, team);
  const aim = all.find((t) => t.id === view.myChoice) ?? all[0];
  const home = game.tiles.find((t) => t.home === team)!.id;
  // Several quick presses go on from each other, not from what the server last said.
  const from = useRef<string | null>(null);
  useEffect(() => {
    from.current = null;
  }, [view.myChoice, view.version]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const way = ARROWS[e.key];
      if (!way || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement || !aim) return;
      e.preventDefault();
      const to = stepAim(landOf(game.tiles), team, from.current ?? aim.id, way);
      if (!to) return;
      from.current = to;
      choose(to);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aim, choose, game, team]);

  if (!aim) return null;
  const rival = aim.team !== undefined && aim.team !== team;
  const Icon = aim.ground === "water" ? Drop : rival ? Sword : Plant;
  return (
    <div className="gw-aim" data-team={team}>
      <span className="gw-aim__hex" aria-hidden="true">
        <Icon size={22} weight="fill" />
      </span>
      <label>
        <span className="gw-aim__what">Planting next</span>
        <select value={aim.id} onChange={(e) => choose(e.target.value)}>
          {all.map((t) => (
            <option key={t.id} value={t.id}>
              {what(t, team)}, {wayTo(home, t.id)}. {meaning(land, t, team)}
            </option>
          ))}
        </select>
        {/* The select above fills this whole card; these are its words, set properly. */}
        <span className="gw-aim__words" aria-hidden="true">
          <b>{what(aim, team)}</b> <i>{wayTo(home, aim.id)}</i>
        </span>
        <small aria-hidden="true">
          {!rival && aim.team === undefined && friends(land, aim.id, team) < 2 && <WarningCircle size={14} weight="fill" />}
          {meaning(land, aim, team)}
        </small>
      </label>
      <span className="gw-aim__keys" aria-hidden="true">
        <ArrowUp size={13} weight="bold" />
        <ArrowLeft size={13} weight="bold" />
        <ArrowDown size={13} weight="bold" />
        <ArrowRight size={13} weight="bold" />
      </span>
      <span className="sr-only" aria-live="polite">
        Aiming at: {what(aim, team)}, {wayTo(home, aim.id)}. {meaning(land, aim, team)}.
      </span>
    </div>
  );
}

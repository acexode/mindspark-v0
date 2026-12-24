"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRef, useState } from "react";
import { ArrowRight, Users } from "@phosphor-icons/react";
import { SoundButton } from "@/features/arena-sound/sound-button";
import { useWorldSound } from "@/features/arena-sound/use-world-sound";
import { cue } from "@/features/arena-sound/player";
import { CityStage } from "@/features/arena/scene/city-stage";
import type { JoinAction } from "@/features/invites/server/room-actions";
import { WORLD_IDS, type WorldId } from "@/lib/domain/arena-live/types";
import { WORLDS } from "../worlds/meta";
import type { Chosen } from "./chosen";
import { JoinRoom } from "./join-room";
import { Poster } from "./poster";

type HallId = WorldId | "blackout";

interface Entry {
  id: HallId;
  name: string;
  line: string;
  who: string;
  href: string;
  go: string;
}

const BLACKOUT: Entry = {
  id: "blackout",
  name: "Bring Back the Light",
  line: "Blackout has taken Nigeria. Win the cities back, one topic at a time.",
  who: "On your own, or two on one laptop",
  href: "/arena/blackout",
  go: "Open the map",
};

const ENTRIES: Entry[] = [
  ...WORLD_IDS.map((id) => ({ id, name: WORLDS[id].name, line: WORLDS[id].line, who: `Live, up to 40 players in teams. ${WORLDS[id].length}`, href: `/arena/worlds/${id}`, go: "Play this world" })),
  BLACKOUT,
];

/** The Arena's front page: one world fills the screen with a game going on in it, and the rest wait along the bottom. */
export function Hall({ records, start, about, join }: { records: Partial<Record<HallId, string>>; start: HallId; about?: Chosen; join: JoinAction }) {
  const [at, setAt] = useState<HallId>(start);
  useWorldSound("hall");
  const row = useRef<HTMLDivElement>(null);
  const entry = ENTRIES.find((e) => e.id === at)!;

  function move(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = ENTRIES[(ENTRIES.indexOf(entry) + step + ENTRIES.length) % ENTRIES.length]!;
    setAt(next.id);
    cue("reveal");
    row.current?.querySelector<HTMLButtonElement>(`[data-id="${next.id}"]`)?.focus();
  }

  return (
    <section className="ah lv-theme" data-world={at} aria-label="The Arena">
      <div className="ah-stage" key={at}>
        {at === "blackout" ? <CityStage cityId="lagos" front={0.6} storm={1} horizon={0.72} className="ah-canvas" /> : <Poster world={at} className="ah-canvas" />}
      </div>
      <div className="ah-top">
        <h1>The Arena</h1>
        <SoundButton className="lv-btn lv-btn--quiet lv-btn--sm ah-sound" />
        <JoinRoom join={join} />
      </div>
      <div className="ah-about" aria-live="polite">
        <h2>{entry.name}</h2>
        <p>{entry.line}</p>
        <div className="ah-go">
          <Link className="lv-btn lv-btn--lg" href={`${entry.href}${about?.query ?? ""}` as Route}>
            {entry.go}
            <ArrowRight size={19} weight="bold" aria-hidden="true" />
          </Link>
          <span className="ah-who">
            <span>
              <Users size={17} weight="bold" aria-hidden="true" /> {entry.who}
            </span>
            {about ? <b>Questions on {about.name}</b> : records[at] && <b className="num">{records[at]}</b>}
          </span>
        </div>
      </div>
      <div className="ah-worlds" role="radiogroup" aria-label="Choose a world" ref={row} onKeyDown={move}>
        {ENTRIES.map((e) => (
          <button key={e.id} type="button" role="radio" aria-checked={e.id === at} tabIndex={e.id === at ? 0 : -1} data-id={e.id} data-world={e.id} onClick={() => {
              setAt(e.id);
              cue("reveal");
            }}>
            {e.id === "blackout" ? <CityStage cityId="lagos" still front={0.6} storm={1} moon={false} horizon={0.78} className="ah-thumb" /> : <Poster world={e.id} still className="ah-thumb" />}
            <span>{e.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

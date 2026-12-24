"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CornersOut } from "@phosphor-icons/react";
import { keepSoundApart } from "@/features/arena-sound/player";
import { SoundButton } from "@/features/arena-sound/sound-button";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { useRoom } from "../room/use-room";
import { useSoundtrack } from "../room/use-soundtrack";
import { Stage } from "../stage/stage";
import { uiOf } from "../worlds";
import { WORLDS } from "../worlds/meta";
import { Band } from "./band";
import { Gather } from "./gather";
import { Soon, Verdict } from "./moments";

const IDLE_MS = 3_500;

function fullScreen(): void {
  // Refused on some phones and inside frames; the picture fills the window either way.
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  change?.catch(() => undefined);
}

/** The controls and the pointer leave the picture when nobody has touched anything for a while. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    const kinds = ["pointermove", "pointerdown", "keydown"] as const;
    for (const kind of kinds) window.addEventListener(kind, wake, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const kind of kinds) window.removeEventListener(kind, wake);
    };
  }, []);
  return idle;
}

/** A live room for a projector or a TV: the whole world, the teams and the news, with nobody's question on it. */
export function ClassScreen({ first: given, address, link }: { first: LiveView; address?: string; link?: string }) {
  const [first] = useState(given);
  const { view, now, offline, gone } = useRoom(first, "screen");
  const world = uiOf(view.world);
  const meta = WORLDS[view.world];
  const focus = useRef<HTMLDivElement>(null);
  const idle = useIdle();
  // A browser plays nothing until the page has been clicked, so the first click is asked for and does both jobs.
  const [begun, setBegun] = useState(false);

  function begin() {
    setBegun(true);
    if (!document.fullscreenElement) fullScreen();
  }

  useEffect(() => keepSoundApart("screen"), []);
  useSoundtrack(view, now, world);

  const stage = view.status === "lobby" ? "lobby" : view.status === "over" ? "over" : view.begun ? "play" : "count";
  if (gone) {
    return (
      <div className="lv ls ls--gone" data-world={view.world}>
        <h1>The big screen is off</h1>
        <p>The room has closed, or its host has left. Whoever is the host now can open the screen again from their lobby.</p>
        <Link className="lv-btn lv-btn--lg" href="/arena">
          Back to the Arena
        </Link>
      </div>
    );
  }
  return (
    <div className="lv ls" data-world={view.world} data-stage={stage} data-idle={(idle && begun) || undefined}>
      <Stage key={view.world} world={world} view={view} focus={focus} big className="lv-scene" />
      <header className="ls-top">
        <p>
          <b>{meta.name}</b>
          <span>{view.scope}</span>
        </p>
        {begun ? (
          <div className="ls-controls">
          <SoundButton className="lv-btn lv-btn--sm lv-btn--quiet" />
          <button type="button" className="lv-btn lv-btn--sm lv-btn--quiet" onClick={fullScreen}>
            <CornersOut size={17} weight="bold" aria-hidden="true" /> Full screen
          </button>
        </div>
        ) : (
          <button type="button" className="ls-begin" onClick={begin}>
            <CornersOut size="1.3em" weight="bold" aria-hidden="true" /> Full screen, with sound
          </button>
        )}
        {stage !== "lobby" && stage !== "over" && (
          <p className="ls-late">
            Room code <b className="num">{view.code}</b>
          </p>
        )}
      </header>
      <div className="lv-stage" ref={focus}>
        {(stage === "play" || stage === "over") && <world.Hud view={view} now={now} />}
      </div>
      {stage === "lobby" && <Gather view={view} address={address} link={link} />}
      {stage === "count" && <Soon view={view} now={now} />}
      {stage === "play" && <Band view={view} now={now} />}
      {stage === "over" && <Verdict view={view} world={world} />}
      {offline && (
        <p className="lv-notice" role="status">
          Connection lost. Joining again…
        </p>
      )}
    </div>
  );
}

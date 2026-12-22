"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SignOut } from "@phosphor-icons/react";
import { SoundButton } from "@/features/arena-sound/sound-button";
import { CHEERS } from "@/lib/domain/arena-live/names";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { Stage } from "../stage/stage";
import { uiOf } from "../worlds";
import { WORLDS } from "../worlds/meta";
import { Ending } from "./ending";
import { Feed } from "./feed";
import { Lobby } from "./lobby";
import { Countdown } from "./countdown";
import { Question } from "./question";
import { useRoom } from "./use-room";
import { useSoundtrack } from "./use-soundtrack";

/** One live room, full screen: the world behind, and in front of it the lobby, the game or the ending. */
export function LiveRoom({ first: given, links }: { first: LiveView; links: string[] }) {
  // The page can be refreshed underneath by the router; the room keeps its own view from the moment it opened.
  const [first] = useState(given);
  const room = useRoom(first);
  const { view, now, act } = room;
  const router = useRouter();
  const world = uiOf(view.world);
  const meta = WORLDS[view.world];
  const focus = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);

  useSoundtrack(view, now, world);
  useEffect(() => {
    if (room.gone) router.replace("/arena");
  }, [room.gone, router]);

  async function leave() {
    await act({ do: "leave" });
    router.push("/arena");
  }

  const stage = view.status === "lobby" ? "lobby" : view.status === "over" ? "over" : view.begun ? "play" : "count";
  const { Hud } = world;
  return (
    <div className="lv" data-world={view.world} data-stage={stage} data-dock={meta.dock}>
      <Stage key={view.world} world={world} view={view} focus={focus} className="lv-scene" onPick={(spot) => stage === "play" && void act({ do: "choose", value: spot })} />

      <header className="lv-bar">
        {leaving ? (
          <span className="lv-leave" role="group" aria-label="Leave the room?">
            {stage === "play" ? "Leave your team?" : "Leave the room?"}
            <button type="button" className="lv-btn lv-btn--sm" onClick={() => void leave()}>
              Leave
            </button>
            <button type="button" className="lv-btn lv-btn--sm lv-btn--quiet" onClick={() => setLeaving(false)}>
              Stay
            </button>
          </span>
        ) : (
          <button type="button" className="lv-btn lv-btn--sm lv-btn--quiet" onClick={() => setLeaving(true)}>
            <SignOut size={17} weight="bold" aria-hidden="true" /> Leave
          </button>
        )}
        <span className="lv-bar__where">
          {meta.name}
          <small>{view.scope}</small>
        </span>
        <span className="lv-bar__end">
          {stage !== "lobby" && <span className="lv-bar__code num">{view.code}</span>}
          <SoundButton className="lv-btn lv-btn--sm lv-btn--quiet" />
        </span>
      </header>

      <div className="lv-stage" ref={focus}>
        {(stage === "play" || stage === "over") && <Hud view={view} now={now} />}
        {stage === "play" && <Feed view={view} now={now} />}
        {stage === "play" && (
          <div className="lv-cheers" role="group" aria-label="Say something to everyone">
            {CHEERS.slice(0, 4).map((words, index) => (
              <button key={words} type="button" onClick={() => void act({ do: "cheer", index })}>
                {words}
              </button>
            ))}
          </div>
        )}
      </div>

      {stage === "lobby" && <Lobby room={room} links={links} />}
      {stage === "count" && <Countdown view={view} now={now} />}
      {stage === "play" && <Question room={room} world={world} />}
      {stage === "over" && <Ending room={room} world={world} />}

      {(room.offline || room.notice) && (
        <p className="lv-notice" role="status">
          {room.offline ? "Connection lost. Joining again…" : room.notice}
        </p>
      )}
    </div>
  );
}

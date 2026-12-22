"use client";

import { useEffect, useRef, useState } from "react";
import { movePoster, posterRoom, posterView } from "@/lib/domain/arena-live/poster";
import type { WorldId } from "@/lib/domain/arena-live/types";
import { Stage } from "../stage/stage";
import { uiOf } from "../worlds";

interface Props {
  world: WorldId;
  /** One picture, no movement: for the small ones. */
  still?: boolean;
  className?: string;
}

const MOVE_MS = 400;

/** A world with a game going on in it, played by computers. When it ends, another begins. */
export function Poster({ world, still, className }: Props) {
  const room = useRef<ReturnType<typeof posterRoom> | null>(null);
  const focus = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(() => {
    room.current = posterRoom(world, Date.now());
    return posterView(room.current, Date.now());
  });

  useEffect(() => {
    if (still) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const now = Date.now();
      const was = room.current!;
      const over = was.status === "over" && now - (was.overAt ?? 0) > 7_000;
      room.current = over ? posterRoom(world, now, 0) : movePoster(was, now);
      if (room.current !== was) setView(posterView(room.current, now));
    }, MOVE_MS);
    return () => window.clearInterval(id);
  }, [world, still]);

  // The river's canoes sit low in their picture, where the page puts its words, so they are kept above them.
  const clear = world === "regatta" && !still;
  return (
    <>
      {clear && <div ref={focus} className="ah-clear" />}
      <Stage world={uiOf(world)} view={view} poster still={still} focus={clear ? focus : undefined} className={className} />
    </>
  );
}

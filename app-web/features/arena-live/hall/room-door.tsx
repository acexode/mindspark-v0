"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { joinRoom, type RoomJoinState } from "@/features/invites/server/room-actions";
import type { WorldId } from "@/lib/domain/arena-live/types";
import { WORLDS } from "../worlds/meta";
import { Poster } from "./poster";

export interface DoorView {
  code: string;
  world: WorldId;
  scope: string;
  players: number;
  started: boolean;
}

/** Outside a room, for someone who came by its link or QR code: which game it is, and a clear yes before a seat is taken. */
export function RoomDoor({ code, world, scope, players, started }: DoorView) {
  const [state, action, pending] = useActionState(joinRoom, {} as RoomJoinState);
  return (
    <section className="ah lv-theme rd" data-world={world} aria-labelledby="room-door">
      <div className="ah-stage">
        <Poster world={world} className="ah-canvas" />
      </div>
      <form action={action} className="rd-ask">
        <input type="hidden" name="code" value={code} />
        <p className="rd-code num" aria-label={`Room code ${code.split("").join(" ")}`}>
          {code}
        </p>
        <h1 id="room-door">Join this room?</h1>
        <p>
          <b>{WORLDS[world].name}</b>, with questions on {scope}. {players === 1 ? "1 player is" : `${players} players are`} in{started ? ", and the game has started" : ""}.
        </p>
        <p>You play under a made-up name. Nobody in the room sees yours.</p>
        {state.error && (
          <p className="aw-error" role="alert">
            {state.error}
          </p>
        )}
        <div className="ah-go">
          <button type="submit" className="lv-btn lv-btn--lg" disabled={pending}>
            {pending ? "Joining…" : "Join the room"}
            {!pending && <ArrowRight size={19} weight="bold" aria-hidden="true" />}
          </button>
          <Link className="lv-btn lv-btn--lg lv-btn--quiet" href="/arena">
            Not now
          </Link>
        </div>
      </form>
    </section>
  );
}

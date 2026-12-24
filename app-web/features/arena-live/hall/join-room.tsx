"use client";

import { useActionState, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import type { JoinAction, RoomJoinState } from "@/features/invites/server/room-actions";
import { CODE_LENGTH } from "@/lib/domain/arena-live/names";

/** The five characters someone read out. */
export function JoinRoom({ join }: { join: JoinAction }) {
  const [typed, setTyped] = useState("");
  const [state, action, pending] = useActionState(join, {} as RoomJoinState);
  // What went wrong was about the code as it was sent; it goes as soon as the code changes.
  const [sent, setSent] = useState("");
  const wrong = !pending && sent === typed ? state.error : undefined;

  return (
    <form className="ah-join" action={action} onSubmit={() => setSent(typed)}>
      <label htmlFor="room-code">Have a room code?</label>
      <span className="ah-join__row">
        <input
          id="room-code"
          name="code"
          value={typed}
          onChange={(e) => setTyped(e.target.value.toUpperCase().slice(0, CODE_LENGTH + 2))}
          placeholder="ABC34"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={Boolean(wrong) || undefined}
          aria-describedby={wrong ? "room-code-wrong" : undefined}
        />
        <button type="submit" className="lv-btn" disabled={pending || typed.length === 0}>
          {pending ? "Joining…" : "Join"}
          {!pending && <ArrowRight size={17} weight="bold" aria-hidden="true" />}
        </button>
      </span>
      {wrong && (
        <small id="room-code-wrong" role="alert">
          {wrong}
        </small>
      )}
    </form>
  );
}

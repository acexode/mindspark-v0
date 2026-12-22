"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { CODE_LENGTH, readCode } from "@/lib/domain/arena-live/names";

/** The five characters someone read out. */
export function JoinRoom() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  const [pending, start] = useTransition();

  return (
    <form
      className="ah-join"
      onSubmit={(e) => {
        e.preventDefault();
        const code = readCode(typed);
        setWrong(!code);
        if (code) start(() => router.push(`/arena/live/${code}`));
      }}
    >
      <label htmlFor="room-code">Have a room code?</label>
      <span className="ah-join__row">
        <input
          id="room-code"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value.toUpperCase().slice(0, CODE_LENGTH + 2));
            setWrong(false);
          }}
          placeholder="ABC34"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? "room-code-wrong" : undefined}
        />
        <button type="submit" className="lv-btn" disabled={pending || typed.length === 0}>
          {pending ? "Joining…" : "Join"}
          {!pending && <ArrowRight size={17} weight="bold" aria-hidden="true" />}
        </button>
      </span>
      {wrong && (
        <small id="room-code-wrong" role="alert">
          A room code has five letters and numbers.
        </small>
      )}
    </form>
  );
}

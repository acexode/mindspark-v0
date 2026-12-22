"use client";

import { useSyncExternalStore } from "react";
import { onSoundMode, setSoundMode, soundMode } from "@/features/arena-sound/player";

/** The music is already playing for the whole room, so forty more copies of it are not needed. Offered, never forced. */
export function SoundHint() {
  const mode = useSyncExternalStore(onSoundMode, soundMode, () => "effects" as const);
  if (mode !== "all") return null;
  return (
    <p className="lv-hint" role="status">
      The music is on the big screen.
      <button type="button" onClick={() => setSoundMode("effects", false)}>
        Effects only here
      </button>
    </p>
  );
}

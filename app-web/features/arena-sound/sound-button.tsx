"use client";

import { useSyncExternalStore } from "react";
import { MusicNotes, SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import { nextSoundMode, onSoundMode, soundMode } from "./player";

const WORDS = { all: "Music on", effects: "Effects only", off: "Sound off" } as const;

/** One button, three choices: everything, effects without the music (for thinking), or silence. */
export function SoundButton({ className }: { className: string }) {
  const mode = useSyncExternalStore(onSoundMode, soundMode, () => "all" as const);
  const Icon = mode === "all" ? MusicNotes : mode === "effects" ? SpeakerHigh : SpeakerSlash;
  return (
    <button type="button" className={className} onClick={nextSoundMode} aria-label={`Sound: ${WORDS[mode]}. Change`}>
      <Icon size={17} weight="bold" aria-hidden="true" />
      <span>{WORDS[mode]}</span>
    </button>
  );
}

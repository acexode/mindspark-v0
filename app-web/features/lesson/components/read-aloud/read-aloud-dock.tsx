"use client";

import { Pause, Play, SkipBack, SkipForward, SpeakerSlash, X } from "@phosphor-icons/react";
import { SPEECH_RATES, voiceLabel } from "@/lib/domain/read-aloud/voices";
import type { ReadAloudController } from "./use-read-aloud";

/** The floating player: transport, where we are, speed and voice. Sits above the lesson, clear of the text. */
export function ReadAloudDock({
  reader,
  onStart,
  onClose,
}: {
  reader: ReadAloudController;
  onStart: () => void;
  onClose: () => void;
}) {
  const { support, status, index, total, rate, voices, voiceURI } = reader;
  const closeButton = (
    <button type="button" className="read-aloud-dock__icon" onClick={onClose} aria-label="Close read aloud" title="Close (Esc)" aria-keyshortcuts="Escape">
      <X size={18} aria-hidden />
    </button>
  );

  if (support !== "ready") {
    return (
      <div className="read-aloud-dock is-message" role="region" aria-label="Read aloud">
        <SpeakerSlash size={20} aria-hidden className="read-aloud-dock__muted-icon" />
        <p className="read-aloud-dock__message" role="status">
          {support === "checking" ? (
            "Getting voices ready…"
          ) : support === "unsupported" ? (
            "This browser can't read aloud. Try Chrome or Edge."
          ) : (
            <>
              No speech voices are installed on this computer.{" "}
              <span>On Windows, add one in Settings › Time &amp; language › Speech, then reload.</span>
            </>
          )}
        </p>
        {closeButton}
      </div>
    );
  }

  const playing = status === "playing";
  const progress = total > 0 ? ((index + 1) / total) * 100 : 0;
  const nextRate = SPEECH_RATES[(SPEECH_RATES.indexOf(rate as (typeof SPEECH_RATES)[number]) + 1) % SPEECH_RATES.length];

  return (
    <div className="read-aloud-dock" role="region" aria-label="Read aloud" data-status={status}>
      <div className="read-aloud-dock__transport">
        <button type="button" className="read-aloud-dock__icon" onClick={reader.previous} disabled={status === "idle" || index === 0} aria-label="Previous sentence" title="Previous (Alt+,)" aria-keyshortcuts="Alt+Comma">
          <SkipBack size={18} weight="fill" aria-hidden />
        </button>
        <button
          type="button"
          className="read-aloud-dock__play"
          onClick={status === "idle" ? onStart : reader.toggle}
          aria-label={playing ? "Pause" : status === "paused" ? "Resume" : "Play"}
          title={`${playing ? "Pause" : "Play"} (Alt+R)`}
          aria-keyshortcuts="Alt+R"
        >
          {playing ? <Pause size={20} weight="fill" aria-hidden /> : <Play size={20} weight="fill" aria-hidden />}
        </button>
        <button type="button" className="read-aloud-dock__icon" onClick={reader.next} disabled={status === "idle" || index >= total - 1} aria-label="Next sentence" title="Next (Alt+.)" aria-keyshortcuts="Alt+Period">
          <SkipForward size={18} weight="fill" aria-hidden />
        </button>
      </div>

      <div className="read-aloud-dock__now">
        <span className="read-aloud-dock__state">
          {playing && <span className="read-aloud-dock__wave" aria-hidden><i /><i /><i /></span>}
          {playing ? "Reading aloud" : status === "paused" ? "Paused" : "Finished"}
        </span>
        <span className="read-aloud-dock__count">{total > 0 ? `${index + 1} of ${total}` : ""}</span>
        <span className="read-aloud-dock__bar" aria-hidden>
          <span style={{ width: `${status === "idle" ? 100 : progress}%` }} />
        </span>
      </div>

      <button type="button" className="read-aloud-dock__rate" onClick={() => reader.setRate(nextRate)} aria-label={`Speed ${rate} times. Change to ${nextRate} times`} title="Speed">
        {rate}×
      </button>

      <label className="read-aloud-dock__voice">
        <span className="sr-only">Voice</span>
        <select className="select" value={voiceURI ?? ""} onChange={(e) => reader.setVoice(e.target.value)}>
          {voices.map((voice) => (
            <option key={voice.voiceURI} value={voice.voiceURI}>
              {voiceLabel(voice)}
            </option>
          ))}
        </select>
      </label>

      {closeButton}
    </div>
  );
}

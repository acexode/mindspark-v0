"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PaperPlaneRight, Timer } from "@phosphor-icons/react";
import { MAX_ANSWER_CHARS } from "@/lib/domain/viva/flow";
import type { TurnView } from "@/lib/domain/viva/view";
import { Cite } from "./cite";
import { PanelMark } from "./panel-mark";
import { personOf, seatOf, type PanelPerson } from "./types";

interface Props {
  turn: TurnView;
  panel: PanelPerson[];
  timerSeconds: number | null;
  busy: boolean;
  error: string | null;
  onAnswer: (text: string) => void;
  onPass: () => void;
}

const clock = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, "0")}`;

/** Counts down from when the question appeared here. The server keeps its own time; this is only for the student. */
function useCountdown(seconds: number | null): number | null {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (!seconds) return;
    const started = Date.now();
    const tick = setInterval(() => setLeft(seconds - Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(tick);
  }, [seconds]);
  return seconds ? left : null;
}

/** The question being asked now, who is asking, what it points at, and the space to answer. */
export function QuestionStage({ turn, panel, timerSeconds, busy, error, onAnswer, onPass }: Props) {
  const id = useId();
  const person = personOf(panel, turn.personaId);
  const [text, setText] = useState("");
  const left = useCountdown(timerSeconds);
  const area = useRef<HTMLTextAreaElement>(null);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  useEffect(() => area.current?.focus({ preventScroll: true }), []);

  function send() {
    if (busy || !text.trim()) return;
    onAnswer(text);
  }

  return (
    <section className="viva-stage" aria-labelledby={`${id}-q`} data-seat={seatOf(panel, turn.personaId) % 3}>
      <header className="viva-stage__who">
        <PanelMark id={turn.personaId} seat={seatOf(panel, turn.personaId)} speaking={!busy} />
        <span>
          <strong>{person.name}</strong>
          <small>{person.role}</small>
        </span>
        <span className="viva-stage__tag">{turn.kind === "follow-up" ? "Follow-up" : `Question ${turn.number}`}</span>
      </header>
      <p id={`${id}-q`} className="viva-stage__question">
        {turn.question}
      </p>
      <Cite cite={turn.cite} />

      <div className={`viva-answer${busy ? " is-busy" : ""}`}>
        {left !== null && (
          <div className={`viva-timer${left <= 0 ? " is-over" : left <= 30 ? " is-low" : ""}`} role="timer" aria-live="off">
            <Timer size={16} aria-hidden />
            <span>{left > 0 ? `${clock(left)} left` : `${clock(left)} over`}</span>
            <span className="viva-timer__bar" aria-hidden>
              <span style={{ transform: `scaleX(${Math.max(0, Math.min(1, (left ?? 0) / (timerSeconds ?? 1)))})` }} />
            </span>
          </div>
        )}
        <label className="sr-only" htmlFor={`${id}-a`}>
          Your answer to {person.name}
        </label>
        <textarea
          id={`${id}-a`}
          ref={area}
          className="viva-answer__area"
          value={text}
          maxLength={MAX_ANSWER_CHARS}
          disabled={busy}
          placeholder="Answer as you would aloud: start with the point, then your reason or evidence."
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="viva-answer__bar">
          <span className="viva-answer__count" aria-live="off">
            {busy ? "The panel is conferring…" : `${words} word${words === 1 ? "" : "s"} · Ctrl + Enter to send`}
          </span>
          <span className="viva-answer__actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={onPass} disabled={busy}>
              Pass on this one
            </button>
            <button type="button" className="btn btn--primary" onClick={send} disabled={busy || !text.trim()}>
              {busy ? "Sending…" : "Answer"} <PaperPlaneRight size={16} aria-hidden />
            </button>
          </span>
        </div>
        {error && (
          <p className="viva-answer__error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

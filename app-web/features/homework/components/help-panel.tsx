"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ChalkboardTeacher, Footprints, Lightbulb, PaperPlaneRight, ShieldCheck } from "@phosphor-icons/react";
import { LimitNotice } from "@/components/ui/limit-notice";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { HelpMode } from "@/lib/domain/homework/types";
import { MAX_MESSAGE_CHARS } from "@/lib/domain/homework/types";
import type { ItemView, SessionView } from "@/lib/server/homework/view";
import { askHomeworkHelp } from "../server/actions";
import { HelpThread } from "./help-thread";

const MODES: Array<{ value: HelpMode; title: string; hint: string; Icon: typeof Lightbulb }> = [
  { value: "hint", title: "Hint me", hint: "One small clue to get you moving", Icon: Lightbulb },
  { value: "guide", title: "Guide me", hint: "One step at a time; you do each step", Icon: Footprints },
  { value: "teach", title: "Teach me", hint: "The idea, shown on a similar example", Icon: ChalkboardTeacher },
];

/**
 * The three kinds of help and the conversation they make. The student picks a kind, or replies to carry on in the
 * last one; every reply has been checked on the server for giving the answer away before it arrives here.
 */
export function HelpPanel({ sessionId, view, onView }: { sessionId: string; view: ItemView; onView(view: SessionView): void }) {
  const { item } = view;
  const lastMode = [...item.turns].reverse().find((t) => t.role === "tutor")?.mode ?? null;
  const [mode, setMode] = useState<HelpMode | null>(lastMode);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [limited, setLimited] = useState<LimitKind | null>(null);
  const [guarded, setGuarded] = useState(false);
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState<{ mode: HelpMode; text?: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pending && item.turns.length > 0) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [item.turns.length, pending]);

  function ask(next: HelpMode, text?: string) {
    setError(null);
    setGuarded(false);
    setMode(next);
    setAsking({ mode: next, text });
    startTransition(async () => {
      const result = await askHomeworkHelp(sessionId, item.id, next, text);
      setAsking(null);
      if (!result.ok) return setError(result.message);
      onView(result.view);
      setMessage("");
      if (result.limited) setLimited(result.limited);
      setGuarded(Boolean(result.guarded));
    });
  }

  return (
    <div className="hw-help">
      <div className="hw-modes" role="group" aria-label="What kind of help?">
        {MODES.map(({ value, title, hint, Icon }) => (
          <button key={value} type="button" className={`hw-mode${mode === value ? " is-on" : ""}`} onClick={() => ask(value)} disabled={pending} aria-pressed={mode === value}>
            <span className="hw-mode__icon" aria-hidden>
              <Icon size={22} weight={mode === value ? "fill" : "duotone"} />
            </span>
            <span className="hw-mode__text">
              <strong>{title}</strong>
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </div>

      <p className="hw-integrity">
        <ShieldCheck size={16} weight="fill" aria-hidden />
        Mindspark won&apos;t give you the final answer to your own question. Every reply is checked before you see it.
      </p>

      {limited && <LimitNotice kind={limited} surface="homework" className="hw-help__limit" />}

      <HelpThread turns={item.turns} examples={view.examples} asking={asking} />

      {guarded && (
        <p className="hw-note hw-note--quiet" role="status">
          <ShieldCheck size={18} aria-hidden />
          The tutor&apos;s reply gave too much away, so you got help from the lesson instead.
        </p>
      )}

      {item.turns.length > 0 && (
        <form
          className="hw-reply"
          onSubmit={(e) => {
            e.preventDefault();
            if (message.trim()) ask(mode ?? "guide", message.trim());
          }}
        >
          <label className="sr-only" htmlFor={`hw-reply-${item.id}`}>
            Your reply
          </label>
          <textarea
            id={`hw-reply-${item.id}`}
            className="hw-reply__area"
            rows={2}
            value={message}
            maxLength={MAX_MESSAGE_CHARS}
            placeholder={mode === "guide" ? "Write your next step, or what you're stuck on" : "Ask a follow-up question"}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (message.trim() && !pending) ask(mode ?? "guide", message.trim());
              }
            }}
          />
          <button type="submit" className="btn btn--primary btn--icon hw-reply__send" disabled={pending || !message.trim()} aria-label="Send">
            <PaperPlaneRight size={18} weight="fill" aria-hidden />
          </button>
        </form>
      )}
      <div ref={end} />
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

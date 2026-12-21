"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowUp, ChatsCircle, Sparkle, Trash } from "@phosphor-icons/react";
import { MAX_QUESTION_CHARS, STARTERS, type ChatMessage } from "@/lib/domain/materials/chat";
import { clearChatAction } from "../server/chat-actions";
import { LimitNotice } from "@/components/ui/limit-notice";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { ExplanationView } from "./explanation-view";

interface Props {
  materialId: string;
  initial: ChatMessage[];
  /** Why asking is not possible yet, e.g. the guide has not been written. */
  unavailable?: string;
}

/** A conversation about one material. Answers stream in; the exchange is saved by the server when it ends. */
export function MaterialChat({ materialId, initial, unavailable }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limited, setLimited] = useState<LimitKind | null>(null);
  const [clearing, startClear] = useTransition();
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const busy = pending !== null;

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, pending]);
  useEffect(() => () => abort.current?.abort(), []);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || busy || unavailable) return;
      setError(null);
      setDraft("");
      setMessages((m) => [...m, { role: "student", text }]);
      setPending("");
      const controller = new AbortController();
      abort.current = controller;
      let answer = "";
      try {
        const response = await fetch(`/api/v1/materials/${materialId}/ask`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: text }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as { error?: string; limit?: LimitKind } | null;
          if (body?.limit === "student" || body?.limit === "global") {
            setLimited(body.limit);
            return;
          }
          throw new Error(body?.error ?? "That did not work. Try again.");
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          answer += value;
          setPending(answer);
        }
        setMessages((m) => [...m, { role: "tutor", text: answer.trim() }]);
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "That did not work. Try again.");
        if (answer.trim()) setMessages((m) => [...m, { role: "tutor", text: answer.trim() }]);
      } finally {
        setPending(null);
      }
    },
    [materialId, busy, unavailable],
  );

  function clear() {
    abort.current?.abort();
    startClear(async () => {
      await clearChatAction(materialId);
      setMessages([]);
      setError(null);
    });
  }

  return (
    <section className="chat card" aria-labelledby="chat-title">
      <header className="chat__head">
        <span className="chat__badge" aria-hidden>
          <ChatsCircle size={20} weight="duotone" />
        </span>
        <div>
          <h2 id="chat-title" className="heading-4">
            Ask about this material
          </h2>
          <p className="text-xs text-muted">Answers come from your material. Anything outside it is marked as general knowledge.</p>
        </div>
        {messages.length > 0 && (
          <button type="button" className="btn btn--ghost btn--sm chat__clear" onClick={clear} disabled={clearing || busy}>
            <Trash size={16} aria-hidden /> Clear
          </button>
        )}
      </header>

      <div className="chat__log" ref={log} role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && pending === null && (
          <div className="chat__empty">
            <Sparkle size={26} weight="duotone" aria-hidden />
            <p>{unavailable ?? "Stuck on something? Ask in your own words, or start with one of these."}</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "student" ? "bubble bubble--me" : "bubble bubble--ai"}>
            {m.role === "student" ? <p>{m.text}</p> : <ExplanationView text={m.text} />}
          </div>
        ))}
        {pending !== null && (
          <div className="bubble bubble--ai" aria-busy>
            {pending ? <ExplanationView text={pending} /> : <p className="chat__thinking">Thinking…</p>}
          </div>
        )}
      </div>

      {limited && <LimitNotice kind={limited} surface="study-lab" className="chat__limit" />}
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}

      {messages.length === 0 && !unavailable && (
        <div className="chat__starters">
          {STARTERS.map((starter) => (
            <button key={starter} type="button" className="chip" disabled={busy} onClick={() => void ask(starter)}>
              {starter}
            </button>
          ))}
        </div>
      )}

      <form
        className="chat__form"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
      >
        <label className="sr-only" htmlFor={`ask-${materialId}`}>
          Your question
        </label>
        <textarea
          id={`ask-${materialId}`}
          className="input chat__input"
          rows={1}
          value={draft}
          maxLength={MAX_QUESTION_CHARS}
          disabled={Boolean(unavailable)}
          placeholder={unavailable ? "Write the study guide first" : "Ask a question…"}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask(draft);
            }
          }}
        />
        <button type="submit" className="btn btn--primary btn--icon chat__send" disabled={busy || !draft.trim() || Boolean(unavailable)} aria-label="Send question">
          <ArrowUp size={20} weight="bold" aria-hidden />
        </button>
      </form>
    </section>
  );
}

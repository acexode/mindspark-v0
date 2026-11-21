"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Sparkle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { TutorTurn } from "@/lib/domain/tutor/fallback";
import type { TutorSource } from "./stream-reply";

export interface TutorMessage extends TutorTurn {
  source?: TutorSource;
  /** Why a preferred model was skipped, shown so a bad key or a used-up free limit is not silent. */
  note?: string;
}

interface TutorMessagesProps {
  messages: TutorMessage[];
  pending: boolean;
  /** Shown while the conversation is empty. */
  empty: ReactNode;
  /** The full page shows the tutor with an avatar; the compact panel does not have room. */
  showSpeaker?: boolean;
}

export function TutorMessages({ messages, pending, empty, showSpeaker = false }: TutorMessagesProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const waitingForFirstChunk = pending && messages[messages.length - 1]?.role !== "tutor";

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages, pending]);

  return (
    <div className="ask-tutor-messages" aria-live="polite" aria-busy={pending}>
      {messages.length === 0 && empty}
      {messages.map((message, i) => (
        <div key={i} className={`tutor-message is-${message.role}`}>
          {showSpeaker && (
            <span className="tutor-speaker" aria-hidden>
              {message.role === "tutor" ? <Sparkle size={16} weight="fill" /> : null}
            </span>
          )}
          <div className="tutor-message-body">
            <MathText text={message.text} />
            {message.source === "fallback" && <span className="tutor-source">Offline guidance</span>}
            {message.role === "tutor" && message.note && message.source !== "scope" && (
              <span className="tutor-source is-note" title={message.note}>
                {message.note}
              </span>
            )}
            {message.source === "cloud" && <span className="tutor-source">Online model</span>}
          </div>
        </div>
      ))}
      {waitingForFirstChunk && (
        <div className="tutor-message is-tutor ask-tutor-typing" role="status">
          {showSpeaker && (
            <span className="tutor-speaker" aria-hidden>
              <Sparkle size={16} weight="fill" />
            </span>
          )}
          <div className="tutor-message-body">
            <span className="sr-only">Tutor is thinking</span>
            <span aria-hidden className="typing-dots">
              <i />
              <i />
              <i />
            </span>
          </div>
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}

"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Sparkle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { TutorTurn } from "@/lib/domain/tutor/fallback";
import type { SkillOfflineState } from "@/lib/domain/skills/dialogue";
import { getSkill } from "@/lib/domain/skills/catalogue";
import { SelectionQuote, SkillOfflineCard, SkillStartRow, SocraticLabel, SocraticPlanNote } from "@/features/skills/renderers/dialogue";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { TutorSource } from "./stream-reply";
import { TutorReply } from "./tutor-reply";
import { TutorAsideLinks } from "./tutor-aside-links";
import type { TutorAsideLink } from "@/lib/domain/tutor/aside-links";

export interface TutorMessage extends TutorTurn {
  source?: TutorSource;
  /** Why a preferred model was skipped, shown so a bad key or a used-up free limit is not silent. */
  note?: string;
  /** The dialogue skill this turn belonged to. */
  skill?: string;
  /** The student turn that started the skill. */
  skillStart?: boolean;
  /** False when a skill was started without typing (the text is the skill's opener). */
  typed?: boolean;
  /** A passage the student highlighted in the lesson. */
  quote?: string;
  skillState?: SkillOfflineState;
  /** The tutor's reply number within the skill. */
  turn?: number;
  /** Fell back because today's tutor time was used up; the panel says so once, below the conversation. */
  limited?: LimitKind;
  /** Links chosen by code under a reply: Why am I stuck?, a worked example. */
  links?: TutorAsideLink[];
}

interface TutorMessagesProps {
  messages: TutorMessage[];
  pending: boolean;
  /** Shown while the conversation is empty. */
  empty: ReactNode;
  /** The full page shows the tutor with an avatar; the compact panel does not have room. */
  showSpeaker?: boolean;
  /** Starts another skill from an offline card. */
  onTrySkill?: (skillId: string) => void;
}

export function TutorMessages({ messages, pending, empty, showSpeaker = false, onTrySkill }: TutorMessagesProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const waitingForFirstChunk = pending && messages[messages.length - 1]?.role !== "tutor";

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages, pending]);

  return (
    <div className="ask-tutor-messages" aria-live="polite" aria-busy={pending}>
      {messages.length === 0 && empty}
      {messages.map((message, i) => {
        if (message.skillStart && message.skill) {
          return <SkillStartRow key={i} skillId={message.skill} quote={message.quote} typed={message.typed ? message.text : undefined} />;
        }
        if (message.skillState === "needs-model" && message.skill) {
          return <SkillOfflineCard key={i} skillId={message.skill} onTry={onTrySkill} />;
        }
        const socratic = message.role === "tutor" && message.skill === "socrates";
        const firstPlanTurn = message.skillState === "plan" && messages.findIndex((m) => m.skillState === "plan") === i;
        return (
          <div key={i} className={`tutor-message is-${message.role}${socratic ? " is-socratic" : ""}`}>
            {showSpeaker && (
              <span className="tutor-speaker" aria-hidden>
                {message.role === "tutor" ? <Sparkle size={16} weight="fill" /> : null}
              </span>
            )}
            <div className="tutor-message-body">
              {firstPlanTurn && <SocraticPlanNote />}
              {socratic && <SocraticLabel turn={message.turn} />}
              {message.role === "student" && message.skill && messages[i - 1]?.skill !== message.skill && <span className="dlg-tag">{getSkill(message.skill)?.name}</span>}
              {message.quote && <SelectionQuote quote={message.quote} />}
              {message.role === "tutor" ? <TutorReply text={message.text} /> : <MathText text={message.text} />}
              {message.source === "fallback" && !message.skillState && <span className="tutor-source">{message.limited ? "Hints from the lesson" : "Offline guidance"}</span>}
              {message.role === "tutor" && message.note && message.source !== "scope" && !message.skillState && (
                <span className="tutor-source is-note" title={message.note}>
                  {message.note}
                </span>
              )}
              {message.source === "cloud" && <span className="tutor-source">Online model</span>}
              {message.role === "tutor" && message.links && <TutorAsideLinks links={message.links} />}
            </div>
          </div>
        );
      })}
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

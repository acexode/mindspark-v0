"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowCounterClockwise, Sparkle } from "@phosphor-icons/react";
import { LimitNotice } from "@/components/ui/limit-notice";
import { MathText } from "@/components/ui/math-text";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { TeachBackView } from "@/lib/domain/teach-back/view";
import { answerTeachBackFollowUp, submitTeachBack } from "../server/actions";
import { BadgeMoment, CoveragePanel } from "./coverage-panel";
import { Feedback, openingFor } from "./feedback";
import { WritingSurface } from "./writing-surface";

interface TeachBackWorkspaceProps {
  subtopicId: string;
  subtopicName: string;
  prompt: string;
  pointCount: number;
  maths: boolean;
  minWords: number;
  maxChars: number;
  /** The last saved attempt, for rereading. */
  last: TeachBackView | null;
  lessonHref: string;
  practiceHref: string | null;
}

function TutorSays({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="tutor-message is-tutor tb-msg">
      <span className="tutor-speaker" aria-hidden>
        <Sparkle size={16} weight="fill" />
      </span>
      <div className="tutor-message-body">
        {label && <span className="tb-msg__label">{label}</span>}
        {children}
      </div>
    </div>
  );
}

function StudentSays({ text }: { text: string }) {
  return (
    <div className="tutor-message is-student tb-msg">
      <div className="tutor-message-body">
        <MathText text={text} />
      </div>
    </div>
  );
}

function Thinking({ text }: { text: string }) {
  return (
    <TutorSays>
      <span className="tb-thinking" role="status">
        <span aria-hidden className="typing-dots">
          <i />
          <i />
          <i />
        </span>
        {text}
      </span>
    </TutorSays>
  );
}

export function TeachBackWorkspace({ subtopicId, subtopicName, prompt, pointCount, maths, minWords, maxChars, last, lessonHref, practiceHref }: TeachBackWorkspaceProps) {
  const [view, setView] = useState<TeachBackView | null>(last);
  const [first, setFirst] = useState<TeachBackView | null>(null);
  const [rereading, setRereading] = useState(Boolean(last));
  const [draft, setDraft] = useState<{ answer: string; followUp?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Set when the last marking fell back to the quick check because today's tutor time was used up. */
  const [limited, setLimited] = useState<LimitKind | null>(null);
  const [pending, startTransition] = useTransition();

  const send = (text: string, step: "first" | "follow-up") => {
    setError(null);
    setDraft(step === "first" ? { answer: text } : { answer: view?.answer ?? "", followUp: text });
    startTransition(async () => {
      const result = step === "first" ? await submitTeachBack(subtopicId, text) : await answerTeachBackFollowUp(subtopicId, text);
      if (!result.ok) {
        setError(result.message);
        setDraft(null);
        return;
      }
      if (step === "first") setFirst(result.view);
      setLimited(result.limited ?? null);
      setView(result.view);
      setDraft(null);
    });
  };

  const restart = () => {
    setView(null);
    setFirst(null);
    setRereading(false);
    setError(null);
    setLimited(null);
  };

  const followUp = view?.followUp;
  const followUpDone = Boolean(followUp?.answer);
  const flagged = new Set(view?.incorrect.map((i) => i.keyPoint).filter((id): id is string => Boolean(id)));
  const writingFirst = !view && !(pending && draft && !draft.followUp);

  return (
    <div className="tb-layout">
      <div className="tb-main">
        {rereading && view && (
          <p className="tb-reread">
            Your last explanation, {new Date(view.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.
            <button type="button" className="btn btn--ghost btn--sm" onClick={restart}>
              <ArrowCounterClockwise size={16} aria-hidden /> Explain it again
            </button>
          </p>
        )}

        <div className="tb-thread" aria-live="polite">
          <TutorSays label="Your turn to teach">
            <p className="tb-prompt">
              <MathText text={prompt} />
            </p>
          </TutorSays>

          {writingFirst && (
            <WritingSurface
              label="Your explanation"
              placeholder="Start with the big idea, then take it one step at a time…"
              submitLabel="Check my explanation"
              pendingLabel="Reading…"
              minWords={minWords}
              maxChars={maxChars}
              maths={maths}
              pending={pending}
              error={error}
              onSubmit={(text) => send(text, "first")}
              autoFocus={!last}
            />
          )}

          {(view || draft) && <StudentSays text={view?.answer ?? draft?.answer ?? ""} />}
          {pending && draft && !draft.followUp && <Thinking text="Reading your explanation against the lesson…" />}

          {(first ?? (!followUpDone ? view : null)) && (
            <TutorSays>
              <Feedback view={(first ?? view)!} opening={openingFor((first ?? view)!, false)} />
            </TutorSays>
          )}
          {limited && !followUpDone && <LimitNotice kind={limited} surface="teach-back" />}

          {followUp && (
            <TutorSays label="One more question">
              <p className="tb-prompt">
                <MathText text={followUp.question} />
              </p>
            </TutorSays>
          )}

          {followUp && !followUp.answer && !draft?.followUp && (
            <WritingSurface
              label="Your answer to the follow-up question"
              placeholder="A sentence or two is enough…"
              submitLabel="Add to my explanation"
              pendingLabel="Reading…"
              minWords={3}
              maxChars={maxChars}
              maths={maths}
              pending={pending}
              error={error}
              onSubmit={(text) => send(text, "follow-up")}
              size="sm"
              autoFocus
            />
          )}

          {(followUp?.answer || draft?.followUp) && <StudentSays text={followUp?.answer ?? draft?.followUp ?? ""} />}
          {pending && draft?.followUp && <Thinking text="Adding that to your explanation…" />}

          {view && followUpDone && (
            <TutorSays label="Updated">
              <Feedback view={view} opening={openingFor(view, true)} since={first} />
            </TutorSays>
          )}
          {limited && followUpDone && <LimitNotice kind={limited} surface="teach-back" />}

          {view?.badge.isNew && <BadgeMoment subtopicName={subtopicName} />}
        </div>

        {view && !pending && (followUpDone || !followUp || rereading) && (
          <div className="tb-next">
            <button type="button" className="btn btn--secondary" onClick={restart}>
              <ArrowCounterClockwise size={18} aria-hidden /> Explain it again
            </button>
            <Link className="btn btn--ghost" href={lessonHref as Route}>
              Back to the lesson
            </Link>
            {practiceHref && (
              <Link className="btn btn--ghost" href={practiceHref as Route}>
                Practise {subtopicName}
              </Link>
            )}
          </div>
        )}
      </div>

      <CoveragePanel view={view} pointCount={pointCount} flagged={flagged} askingAbout={followUp && !followUp.answer ? followUp.pointId : undefined} />
    </div>
  );
}

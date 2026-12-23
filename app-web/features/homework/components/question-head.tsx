"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState, useTransition } from "react";
import { ArrowRight, BookOpenText, CaretDown, Compass } from "@phosphor-icons/react";
import { SketchIt } from "@/features/board/components/sketch-it";
import { sketchHelps } from "@/lib/domain/board/sketchable";
import { MathText } from "@/components/ui/math-text";
import type { ItemView, SessionView } from "@/lib/server/homework/view";
import { chooseHomeworkSubtopic } from "../server/actions";

/**
 * The question as the student confirmed it, and where it sits in the curriculum: "This looks like: Simultaneous
 * equations (SS2)", with its lesson one tap away and "Not this?" for the matcher's other candidates.
 */
export function QuestionHead({ sessionId, view, index, onView }: { sessionId: string; view: ItemView; index: number; onView(view: SessionView): void }) {
  const { item, subtopic, alternatives } = view;
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function pick(subtopicId: string) {
    startTransition(async () => {
      const result = await chooseHomeworkSubtopic(sessionId, item.id, subtopicId);
      if (result.ok) {
        onView(result.view);
        setOpen(false);
      }
    });
  }

  return (
    <section className="hw-question" aria-label={`Question ${item.label ?? index + 1}`}>
      <p className="hw-question__tag">Question {item.label ?? index + 1}</p>
      <div className="hw-question__text">
        <MathText text={item.text} />
      </div>
      {sketchHelps({ stem: item.text }) && (
        <div className="qc-aids">
          <SketchIt key={item.id} link={{ kind: "homework", ref: `${sessionId}:${item.id}` }} />
        </div>
      )}

      <div className="hw-map">
        {subtopic ? (
          <>
            <span className="hw-map__icon" aria-hidden>
              <Compass size={20} weight="duotone" />
            </span>
            <p className="hw-map__line">
              This looks like <strong>{subtopic.name}</strong>
              <span className="hw-map__meta">
                {" "}
                ({subtopic.levelLabel}) · {subtopic.subjectName}
              </span>
            </p>
            <div className="hw-map__actions">
              {subtopic.hasLesson && (
                <Link href={subtopic.href as Route} className="btn btn--ghost btn--sm">
                  <BookOpenText size={16} aria-hidden /> Open the lesson <ArrowRight size={14} aria-hidden />
                </Link>
              )}
              {alternatives.length > 0 && (
                <button type="button" className="btn btn--ghost btn--sm" aria-expanded={open} aria-controls={`hw-alt-${item.id}`} onClick={() => setOpen((o) => !o)}>
                  Not this? <CaretDown size={14} aria-hidden className={open ? "is-flipped" : undefined} />
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="hw-map__line hw-map__line--none">
            Mindspark couldn&apos;t match this to a lesson in your subjects. The help still works; it just can&apos;t lean on a lesson or offer practice.
          </p>
        )}
      </div>
      {open && (
        <div id={`hw-alt-${item.id}`} className="hw-map__alts" role="group" aria-label="Other lessons it might be">
          <span>It might be:</span>
          {alternatives.map((alt) => (
            <button key={alt.id} type="button" className="hw-chip" onClick={() => pick(alt.id)} disabled={pending}>
              {alt.name} <small>({alt.levelLabel})</small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

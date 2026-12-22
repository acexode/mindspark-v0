"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Target } from "@phosphor-icons/react";
import { QuestionCard } from "@/features/practice/components/question-card";
import type { ItemView, SessionView } from "@/lib/server/homework/view";
import { skipHomeworkCheck, submitHomeworkAnswer } from "../server/actions";

/**
 * Offered when the student's mastery of the mapped subtopic is low or untested: two quick bank questions first, so
 * help starts from what they actually know. Marked like any practice. Always skippable.
 */
export function WarmUp({ sessionId, view, onView, onDone }: { sessionId: string; view: ItemView; onView(view: SessionView): void; onDone(): void }) {
  const { item, check, subtopic, mastery } = view;
  const [answered, setAnswered] = useState<Record<string, boolean>>(item.check?.answered ?? {});
  const [pending, startTransition] = useTransition();
  const total = check.length;
  const done = Object.keys(answered).length;
  const right = Object.values(answered).filter(Boolean).length;

  function skip() {
    startTransition(async () => {
      const result = await skipHomeworkCheck(sessionId, item.id);
      if (result.ok) onView(result.view);
      onDone();
    });
  }

  const why =
    !mastery || mastery.answered === 0
      ? `You haven't practised ${subtopic?.name ?? "this"} in Mindspark yet.`
      : `Your mastery of ${subtopic?.name ?? "this"} is ${Math.round(mastery.score)}% so far.`;

  return (
    <div className="hw-warm">
      <div className="hw-warm__intro">
        <span className="hw-warm__icon" aria-hidden>
          <Target size={22} weight="duotone" />
        </span>
        <div>
          <h2 className="hw-panel-title">Two quick questions first</h2>
          <p className="hw-panel-lead">
            {why} These show where to start, and they count as practice.
          </p>
        </div>
      </div>

      <ol className="hw-bank">
        {check.map((question, i) => (
          <li key={question.id}>
            <p className="hw-bank__num">
              {i + 1} of {total}
            </p>
            <QuestionCard
              question={question}
              compact
              surface="homework"
              submit={(questionId, answer, context) => submitHomeworkAnswer(sessionId, item.id, questionId, answer, context)}
              onAnswered={(result) => setAnswered((prev) => (question.id in prev ? prev : { ...prev, [question.id]: result.correct }))}
            />
          </li>
        ))}
      </ol>

      {done === total ? (
        <div className="hw-warm__end" role="status">
          <p>
            <strong>
              {right} of {total} right.
            </strong>{" "}
            {right === total
              ? "You know the basics. Now try your own question."
              : right === 0
                ? "Worth a look at the lesson first, or ask Teach me to see the idea on a similar example."
                : "A good start. Guide me will take you through yours one step at a time."}
          </p>
          <button type="button" className="btn btn--primary" onClick={onDone}>
            Go to my question <ArrowRight size={18} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="hw-warm__skip">
          <button type="button" className="btn btn--ghost" onClick={skip} disabled={pending}>
            Skip these, go to my question <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

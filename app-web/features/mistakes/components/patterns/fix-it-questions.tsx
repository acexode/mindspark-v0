"use client";

import { useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import type { PublicQuestion } from "@/lib/content/schema";
import { QuestionCard } from "@/features/practice/components/question-card";
import { finishFixIt } from "@/features/mistakes/server/pattern-actions";

/**
 * The fix-it pathway's last step: three targeted questions, graded as ordinary practice. Finishing them sets the
 * first follow-up three days on. `done` is true when the pathway was finished on an earlier visit.
 */
export function FixItQuestions({ id, questions, done: doneBefore }: { id: string; questions: PublicQuestion[]; done: boolean }) {
  const [list] = useState(questions);
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState<string | null>(null);

  if (finished) {
    return (
      <div className="pt-fix-done" role="status">
        <CheckCircle size={22} weight="fill" aria-hidden />
        <div>
          <strong>
            {right} of {list.length} right.
          </strong>{" "}
          {finished}
        </div>
      </div>
    );
  }

  const current = list[index];
  if (!current) return <p className="text-muted">There are no more questions on this yet.</p>;
  const last = index + 1 >= list.length;

  return (
    <div className="pt-fix-questions">
      <p className="pt-fix-questions__count">
        Question {index + 1} of {list.length}
        {doneBefore && " · you finished these before; more practice never hurts"}
      </p>
      <QuestionCard
        key={current.id}
        question={current}
        compact
        onAnswered={(result) => {
          setAnswered(true);
          if (result.correct) setRight((n) => n + 1);
        }}
      />
      {answered && (
        <button
          type="button"
          className="primary-action"
          onClick={async () => {
            if (!last) {
              setIndex(index + 1);
              setAnswered(false);
              return;
            }
            const result = await finishFixIt(id);
            setFinished(result.reason ?? "Well done for working through it.");
          }}
        >
          {last ? "Finish the fix" : "Next question"}
        </button>
      )}
    </div>
  );
}

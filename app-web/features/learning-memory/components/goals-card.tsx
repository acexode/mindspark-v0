"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PencilSimple, Plus, X } from "@phosphor-icons/react";
import { addMemoryGoal, editMemoryGoal, removeMemoryGoal, type MemoryActionResult } from "@/features/learning-memory/server/actions";
import { GOAL_MAX_CHARS, MAX_GOALS } from "@/lib/domain/learning-memory/edit";
import type { LearningMemory } from "@/lib/domain/learning-memory/types";
import { shortDate } from "./format";

type Goal = LearningMemory["goals"][number];

function GoalForm({ initial, label, submitLabel, onSave, onCancel }: { initial: string; label: string; submitLabel: string; onSave: (text: string) => Promise<MemoryActionResult>; onCancel: () => void }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const id = useId();

  return (
    <form
      className="mem-goal-form"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await onSave(text);
          if (!result.ok) setError(result.error);
        });
      }}
    >
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <input
        id={id}
        className="input"
        value={text}
        maxLength={GOAL_MAX_CHARS}
        onChange={(e) => setText(e.target.value)}
        placeholder="For example: get a credit in Further Maths"
        aria-describedby={`${id}-hint ${id}-error`}
        autoFocus
      />
      <p id={`${id}-hint`} className="field__hint">
        In your own words, about your studies. Keep names, phone numbers and other personal details out.
      </p>
      <p id={`${id}-error`} className="field__error" role="alert">
        {error}
      </p>
      <div className="mem-goal-form__actions">
        <button type="submit" className="btn btn--primary btn--sm" disabled={pending || text.trim().length === 0}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The student's goals, in their own words: edit, remove, add up to five. */
export function GoalsCard({ goals }: { goals: Goal[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();

  const done = (message: string) => (result: MemoryActionResult) => {
    if (result.ok) {
      setEditing(null);
      setAdding(false);
      setStatus(message);
      router.refresh();
    }
    return result;
  };

  return (
    <section className="mem-card" aria-labelledby="mem-goals">
      <header className="mem-card__head">
        <h2 id="mem-goals">Your goals</h2>
        <p>What you are working towards. The tutor keeps these in mind.</p>
      </header>
      {goals.length === 0 && !adding && <p className="mem-none">No goals yet. Add one and the tutor will keep it in mind.</p>}
      <ul className="mem-facts">
        {goals.map((goal) =>
          editing === goal.id ? (
            <li key={goal.id} className="mem-fact is-editing">
              <GoalForm
                initial={goal.text}
                label="Edit this goal"
                submitLabel="Save goal"
                onSave={async (text) => done("Goal saved.")(await editMemoryGoal({ id: goal.id, text }))}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={goal.id} className="mem-fact">
              <div className="mem-fact__body">
                <p className="mem-fact__text mem-goal">{goal.text}</p>
                <p className="mem-fact__basis">{goal.fromOnboarding ? "From when you set up Mindspark" : `Set on ${shortDate(goal.setOn)}`}</p>
              </div>
              <div className="mem-fact__actions">
                <button type="button" className="mem-link" onClick={() => setEditing(goal.id)} aria-label={`Edit goal: ${goal.text}`}>
                  <PencilSimple size={14} weight="bold" aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  className="mem-remove"
                  disabled={pending}
                  aria-label={`Remove goal: ${goal.text}`}
                  onClick={() => startTransition(async () => void done("Goal removed.")(await removeMemoryGoal({ id: goal.id })))}
                >
                  <X size={14} weight="bold" aria-hidden /> Remove
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      {adding ? (
        <GoalForm initial="" label="A new goal" submitLabel="Add goal" onSave={async (text) => done("Goal added.")(await addMemoryGoal({ text }))} onCancel={() => setAdding(false)} />
      ) : goals.length < MAX_GOALS ? (
        <button type="button" className="mem-add" onClick={() => setAdding(true)}>
          <Plus size={16} weight="bold" aria-hidden /> Add a goal
        </button>
      ) : (
        <p className="mem-none">You have {MAX_GOALS} goals, the most Mindspark keeps. Remove one to add another.</p>
      )}
      <p className="mem-status" role="status">
        {status}
      </p>
    </section>
  );
}

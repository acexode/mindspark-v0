"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight, Info, Plus, Trash } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { MAX_ITEMS, MAX_ITEM_CHARS, type HomeworkSource } from "@/lib/domain/homework/types";
import { confirmHomework } from "../server/actions";

interface Draft {
  key: number;
  label: string;
  text: string;
}

/**
 * The student checks what was read before anything else happens: edit, remove, add. Only on confirming are the
 * questions placed in the curriculum. A photo's misreading is caught here by the person who can see the sheet.
 */
export function ConfirmQuestions({ sessionId, initial, readBy, source }: { sessionId: string; initial: Array<{ label: string; text: string }>; readBy: "model" | "split"; source: HomeworkSource }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Draft[]>(() => initial.map((q, i) => ({ key: i, ...q })));
  const [nextKey, setNextKey] = useState(initial.length);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const kept = drafts.filter((d) => d.text.trim().length >= 4);

  function change(key: number, patch: Partial<Draft>) {
    setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  }

  function add() {
    setDrafts((all) => [...all, { key: nextKey, label: String(all.length + 1), text: "" }]);
    setNextKey((k) => k + 1);
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await confirmHomework(
        sessionId,
        kept.map((d) => ({ label: d.label.trim() || undefined, text: d.text })),
      );
      if (!result.ok) return setError(result.message);
      router.refresh();
    });
  }

  return (
    <div className="hw-confirm">
      {source === "photo" && (
        <p className="hw-note">
          <Info size={18} aria-hidden />
          Read from a photo by the online model. Check numbers and signs closely: a 1 and a 7, or a minus sign, are easy to misread.
        </p>
      )}
      {readBy === "split" && source !== "typed" && (
        <p className="hw-note">
          <Info size={18} aria-hidden />
          No model was free to read this, so it was split by its numbering. Tidy any question that ran into the next.
        </p>
      )}

      <ol className="hw-confirm__list">
        {drafts.map((d, i) => (
          <li key={d.key} className="hw-confirm__item">
            <label className="hw-confirm__num">
              <span className="sr-only">Number for question {i + 1}</span>
              <span aria-hidden>Q</span>
              <input value={d.label} maxLength={12} onChange={(e) => change(d.key, { label: e.target.value })} placeholder={String(i + 1)} />
            </label>
            <div className="hw-confirm__body">
              <label className="sr-only" htmlFor={`hw-q-${d.key}`}>
                Question {i + 1}
              </label>
              <textarea
                id={`hw-q-${d.key}`}
                className="hw-confirm__text"
                value={d.text}
                rows={Math.min(8, Math.max(1, Math.ceil(d.text.length / 80)))}
                maxLength={MAX_ITEM_CHARS}
                onChange={(e) => change(d.key, { text: e.target.value })}
                placeholder="Type the question"
              />
              {/\$[^$]+\$/.test(d.text) && (
                <div className="hw-confirm__preview">
                  <MathText text={d.text} />
                </div>
              )}
            </div>
            <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={() => setDrafts((all) => all.filter((x) => x.key !== d.key))} aria-label={`Remove question ${i + 1}`}>
              <Trash size={18} aria-hidden />
            </button>
          </li>
        ))}
      </ol>

      <div className="hw-confirm__bar">
        <button type="button" className="btn btn--secondary" onClick={add} disabled={drafts.length >= MAX_ITEMS}>
          <Plus size={18} aria-hidden /> Add a question
        </button>
        <button type="button" className="btn btn--primary btn--lg" onClick={confirm} disabled={pending || kept.length === 0}>
          {pending ? "Finding the lessons…" : kept.length === 1 ? "This is right, start" : `These ${kept.length} are right, start`}
          {!pending && <ArrowRight size={18} aria-hidden />}
        </button>
      </div>
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

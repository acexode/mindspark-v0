"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowBendDownLeft, CheckCircle, Lightbulb, Keyboard, MagnifyingGlass, Sparkle, WarningCircle } from "@phosphor-icons/react";
import { LimitNotice } from "@/components/ui/limit-notice";
import { MathText } from "@/components/ui/math-text";
import { MathInput, type MathInputHandle } from "@/features/maths-workspace/components/math-input";
import { WorkLines } from "@/features/maths-workspace/components/work-lines";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { ItemView, SessionView } from "@/lib/server/homework/view";
import { askHomeworkHelp, reviewHomeworkAttempt } from "../server/actions";

const KEYS = [
  { label: "±", latex: "\\pm", name: "Insert plus or minus" },
  { label: "√", latex: "\\sqrt{#0}", name: "Insert a square root" },
  { label: "a/b", latex: "\\frac{#0}{#?}", name: "Insert a fraction" },
  { label: "x²", latex: "#@^{2}", name: "Square" },
];

/**
 * "Check my working". Maths the step checker can follow is written one line at a time and checked exactly, with the
 * first line that goes wrong named (no model needed). Anything else is written out and read by the tutor, which
 * points to the first slip without writing the corrected line.
 */
export function WorkingPanel({ sessionId, view, onView, onHelp }: { sessionId: string; view: ItemView; onView(view: SessionView): void; onHelp(): void }) {
  const { item, mathsStart } = view;
  const attempt = item.attempt;
  const input = useRef<MathInputHandle>(null);
  const [lines, setLines] = useState<string[]>(attempt?.kind === "maths" ? attempt.lines : []);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [text, setText] = useState(attempt && attempt.kind !== "maths" ? (attempt.lines[0] ?? "") : "");
  const [error, setError] = useState<string | null>(null);
  const [limited, setLimited] = useState<LimitKind | null>(null);
  const [pending, startTransition] = useTransition();
  const fresh = attempt?.kind === "maths" && attempt.lines.join("\n") === lines.join("\n");
  const checks = fresh ? (attempt.checks ?? []) : lines.map(() => null);

  function review(body: { lines?: string[]; text?: string }) {
    setError(null);
    startTransition(async () => {
      const result = await reviewHomeworkAttempt(sessionId, item.id, body);
      if (!result.ok) return setError(result.message);
      onView(result.view);
      setLimited(result.limited ?? null);
    });
  }

  function addLine() {
    const latex = draft.trim();
    if (!latex) return;
    setLines((all) => (editing === null ? [...all, latex] : all.map((line, i) => (i === editing ? latex : line))));
    setEditing(null);
    input.current?.setValue("");
    input.current?.focus();
  }

  function hintOnLine(index: number) {
    startTransition(async () => {
      const result = await askHomeworkHelp(sessionId, item.id, "hint", `I went wrong at line ${index + 1} of my working: $${lines[index]}$. Give me a hint about that line.`);
      if (result.ok) onView(result.view);
      onHelp();
    });
  }

  if (mathsStart) {
    const wrong = fresh ? (attempt.firstProblem ?? null) : null;
    return (
      <div className="hw-working">
        <h2 className="hw-panel-title">Write your working, one line at a time</h2>
        <p className="hw-panel-lead">Each line is checked against the one before it, so you find the exact step where a slip crept in. Nothing is marked.</p>
        <div className="mw-sheet hw-sheet">
          <WorkLines
            start={mathsStart}
            lines={lines}
            checks={checks}
            editing={editing}
            locked={pending}
            onEdit={(i) => {
              setEditing(i);
              input.current?.setValue(lines[i] ?? "");
              input.current?.focus();
            }}
            onRemove={(i) => {
              setEditing(null);
              setLines((all) => all.filter((_, j) => j !== i));
            }}
          />
          <div className={`mw-compose${editing !== null ? " is-editing" : ""}`}>
            <div className="mw-compose__row">
              <span className="mw-line__num" aria-hidden>
                {editing === null ? lines.length + 1 : editing + 1}
              </span>
              <MathInput ref={input} label={editing === null ? `Line ${lines.length + 1} of your working` : `Edit line ${editing + 1}`} onChange={setDraft} onSubmit={addLine} />
              <button type="button" className="btn btn--secondary mw-compose__add" onClick={addLine} disabled={!draft.trim()}>
                <ArrowBendDownLeft size={18} aria-hidden />
                <span>{editing === null ? "Add line" : "Update"}</span>
              </button>
            </div>
            <div className="mw-compose__keys" role="group" aria-label="Quick keys">
              {KEYS.map((key) => (
                <button key={key.label} type="button" className="mw-key" onClick={() => input.current?.typeLatex(key.latex)} aria-label={key.name}>
                  {key.label}
                </button>
              ))}
              <button type="button" className="mw-key mw-key--wide" onClick={() => input.current?.showKeyboard()}>
                <Keyboard size={16} aria-hidden /> Keyboard
              </button>
            </div>
          </div>
        </div>
        <div className="hw-working__bar">
          <button type="button" className="btn btn--primary" onClick={() => review({ lines })} disabled={pending || lines.length === 0}>
            <MagnifyingGlass size={18} aria-hidden /> {pending ? "Checking…" : "Check my working"}
          </button>
        </div>
        {fresh && attempt.text && (
          <div className={`hw-verdict${attempt.solved ? " is-good" : wrong !== null ? " is-wrong" : ""}`} role="status">
            {attempt.solved ? <CheckCircle size={22} weight="fill" aria-hidden /> : <WarningCircle size={22} weight="fill" aria-hidden />}
            <p>{attempt.text}</p>
            {wrong !== null && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => hintOnLine(wrong)} disabled={pending}>
                <Lightbulb size={16} aria-hidden /> Hint about line {wrong + 1}
              </button>
            )}
          </div>
        )}
        {error && (
          <p className="banner banner--error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="hw-working">
      <h2 className="hw-panel-title">Show your working</h2>
      <p className="hw-panel-lead">Write how you went about it, step by step, and your answer. The tutor points to the first thing that goes wrong, without fixing it for you.</p>
      <label className="sr-only" htmlFor={`hw-work-${item.id}`}>
        Your working
      </label>
      <textarea id={`hw-work-${item.id}`} className="hw-form__area" rows={7} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="Step 1: …" />
      <div className="hw-working__bar">
        <button type="button" className="btn btn--primary" onClick={() => review({ text })} disabled={pending || text.trim().length < 3}>
          <MagnifyingGlass size={18} aria-hidden /> {pending ? "Reading your working…" : "Check my working"}
        </button>
      </div>
      {limited && <LimitNotice kind={limited} surface="homework" />}
      {attempt && attempt.kind !== "maths" && attempt.text && (
        <div className={`hw-verdict${attempt.kind === "unavailable" ? " is-quiet" : ""}`} role="status">
          {attempt.kind === "tutor" ? <Sparkle size={20} weight="fill" aria-hidden /> : <WarningCircle size={20} aria-hidden />}
          <div>
            {attempt.kind === "tutor" && <span className="hw-msg__source is-ai">AI feedback</span>}
            <p>
              <MathText text={attempt.text} />
            </p>
          </div>
        </div>
      )}
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

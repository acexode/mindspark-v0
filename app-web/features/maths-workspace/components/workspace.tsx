"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowBendDownLeft, Keyboard } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { LineCheck, WorkCheck } from "@/lib/domain/maths-workspace/check";
import type { WorkspaceHint } from "@/lib/domain/maths-workspace/hints";
import type { WorkspaceProblem } from "@/lib/domain/maths-workspace/problems";
import type { AnswerResult } from "@/features/learning/server/answer-actions";
import { askWorkspaceHint, checkWorkspace, submitWorkspaceAnswer } from "../server/actions";
import { PatternCheckCard } from "@/features/mistakes/components/patterns/pattern-check-card";
import { FinishCard } from "./finish-card";
import { HintCard } from "./hint-card";
import { MathInput, type MathInputHandle } from "./math-input";
import { WorkLines } from "./work-lines";

interface WorkspaceProps {
  problem: WorkspaceProblem;
  /** A bank question: the finished answer is submitted and graded like practice. */
  graded: boolean;
  backHref: string;
  backLabel: string;
  nextHref: string | null;
}

/** Quick keys for what is fiddly to type; the maths keyboard has the rest. */
const INSERTS: Array<{ label: string; latex: string; name: string }> = [
  { label: "or", latex: "\\text{ or }", name: "Insert or, between two answers" },
  { label: "±", latex: "\\pm", name: "Insert plus or minus" },
  { label: "√", latex: "\\sqrt{#0}", name: "Insert a square root" },
  { label: "a/b", latex: "\\frac{#0}{#?}", name: "Insert a fraction" },
  { label: "x²", latex: "#@^{2}", name: "Square" },
];

export function Workspace({ problem, graded, backHref, backLabel, nextHref }: WorkspaceProps) {
  const input = useRef<MathInputHandle>(null);
  const finish = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [checks, setChecks] = useState<Array<LineCheck | null>>([]);
  const [work, setWork] = useState<WorkCheck | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<WorkspaceHint | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const [hinting, startHint] = useTransition();
  const [submitting, startSubmit] = useTransition();
  const stats = useRef({ hints: 0, slips: new Set<string>(), startedAt: 0 });

  useEffect(() => {
    stats.current.startedAt = Date.now();
  }, []);

  const solved = Boolean(work?.solved);
  const locked = result !== null;
  const wrongIndex = work?.firstProblem ?? null;

  useEffect(() => {
    if (solved) finish.current?.querySelector<HTMLElement>(".mw-finish")?.focus();
  }, [solved]);

  function recheck(next: string[]) {
    setLines(next);
    setChecks(next.map((line, i) => (lines[i] === line ? (checks[i] ?? null) : null)));
    setError(null);
    startCheck(async () => {
      const response = await checkWorkspace(problem.ref, next);
      if (!response.ok) return setError(response.message);
      setWork(response.check);
      setChecks(response.check.lines);
      const bad = response.check.firstProblem;
      if (bad !== null && response.check.lines[bad]?.status === "wrong") stats.current.slips.add(`${bad}:${next[bad]}`);
    });
  }

  function addLine() {
    const latex = draft.trim();
    if (!latex || checking || locked) return;
    const next = editing === null ? [...lines, latex] : lines.map((line, i) => (i === editing ? latex : line));
    setEditing(null);
    setHint(null);
    input.current?.setValue("");
    recheck(next);
    input.current?.focus();
  }

  function edit(index: number) {
    setEditing(index);
    input.current?.setValue(lines[index] ?? "");
    input.current?.focus();
  }

  function remove(index: number) {
    if (editing === index) {
      setEditing(null);
      input.current?.setValue("");
    }
    setHint(null);
    recheck(lines.filter((_, i) => i !== index));
  }

  function askHint() {
    startHint(async () => {
      const response = await askWorkspaceHint(problem.ref, lines);
      if (!response.ok) return setError(response.message);
      stats.current.hints += 1;
      setHint(response.hint);
    });
  }

  function submit() {
    setSubmitError(null);
    startSubmit(async () => {
      const response = await submitWorkspaceAnswer(problem.ref, lines, {
        hintsUsed: stats.current.hints,
        slips: stats.current.slips.size,
        ms: Date.now() - stats.current.startedAt,
      });
      if (!response.ok) return setSubmitError(response.message);
      setResult(response.result);
    });
  }

  const status = checking
    ? "Checking…"
    : work === null
      ? "Write the first line of your working below."
      : wrongIndex !== null
        ? `Line ${wrongIndex + 1} needs another look.`
        : solved
          ? "Solved."
          : `${lines.length} line${lines.length === 1 ? "" : "s"}, all following on.`;

  return (
    <div className="mw-layout">
      <div className="mw-main">
        <section className="mw-problem" aria-label="The problem">
          <p className="mw-problem__text">
            <MathText text={problem.statement} />
          </p>
        </section>

        <section className="mw-sheet" aria-label="Working">
          <WorkLines start={problem.start} lines={lines} checks={checks} editing={editing} locked={locked} onEdit={edit} onRemove={remove} />

          {!locked && !solved && (
            <div className={`mw-compose${editing !== null ? " is-editing" : ""}`}>
              <div className="mw-compose__row">
                <span className="mw-line__num" aria-hidden>
                  {editing === null ? lines.length + 1 : editing + 1}
                </span>
                <MathInput
                  ref={input}
                  label={editing === null ? `Line ${lines.length + 1} of your working` : `Edit line ${editing + 1}`}
                  onChange={setDraft}
                  onSubmit={addLine}
                />
                <button type="button" className="btn btn--primary mw-compose__add" onClick={addLine} disabled={!draft.trim() || checking}>
                  <ArrowBendDownLeft size={18} aria-hidden />
                  <span>{editing === null ? "Add line" : "Update"}</span>
                </button>
              </div>
              <div className="mw-compose__keys" role="group" aria-label="Quick keys">
                {INSERTS.map((key) => (
                  <button key={key.label} type="button" className="mw-key" onClick={() => input.current?.typeLatex(key.latex)} aria-label={key.name}>
                    {key.label}
                  </button>
                ))}
                <button type="button" className="mw-key mw-key--wide" onClick={() => input.current?.showKeyboard()}>
                  <Keyboard size={16} aria-hidden /> Keyboard
                </button>
                {editing !== null && (
                  <button
                    type="button"
                    className="mw-key mw-key--wide"
                    onClick={() => {
                      setEditing(null);
                      input.current?.setValue("");
                    }}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </div>
          )}
          <p className="mw-status" role="status">
            {status}
          </p>
          {error && (
            <p className="mw-error" role="alert">
              {error}
            </p>
          )}
        </section>

        {solved && (
          <div ref={finish}>
            <FinishCard
              graded={graded}
              answer={lines[lines.length - 1] ?? ""}
              pending={submitting}
              result={result}
              error={submitError}
              nextHref={nextHref}
              backHref={backHref}
              backLabel={backLabel}
              onSubmit={submit}
            />
            {result && <PatternCheckCard />}
          </div>
        )}
      </div>

      <aside className="mw-side" aria-label="Help" hidden={solved}>
        <HintCard hint={hint} pending={hinting} disabled={locked || solved || checking} hasWrongLine={wrongIndex !== null} onAsk={askHint} />
        <section className="mw-card mw-how">
          <h2 className="mw-card__title">How it works</h2>
          <ul>
            <li>Write one step per line. Each line is checked against the one before it.</li>
            <li>A line that doesn&apos;t follow is marked, with the likely slip. Edit it, or remove it and try again.</li>
            <li>
              <MathText
                text={
                  problem.kind === "solve"
                    ? `When your last line is the answer, like $${problem.variable ?? "x"} = 2$ or $${problem.variable ?? "x"} = 3$, you are done.`
                    : "When your last line is a plain value, like $8$ or $\\frac{3}{4}$, you are done."
                }
              />
            </li>
          </ul>
        </section>
      </aside>
    </div>
  );
}

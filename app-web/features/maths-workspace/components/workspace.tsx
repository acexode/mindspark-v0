"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ClockCounterClockwise } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { LineCheck, WorkCheck } from "@/lib/domain/maths-workspace/check";
import type { WorkspaceHint } from "@/lib/domain/maths-workspace/hints";
import type { WorkspaceProblem } from "@/lib/domain/maths-workspace/problems";
import type { AnswerResult } from "@/features/learning/server/answer-actions";
import { askWorkspaceHint, checkWorkspace, submitWorkspaceAnswer } from "../server/actions";
import { PatternCheckCard } from "@/features/mistakes/components/patterns/pattern-check-card";
import { FinishCard } from "./finish-card";
import { HintCard } from "./hint-card";
import { Compose } from "./compose";
import type { MathInputHandle } from "./math-input";
import { SketchIt } from "@/features/board/components/sketch-it";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { useDraftSaving } from "./use-draft";
import { WorkLines } from "./work-lines";

interface WorkspaceProps {
  problem: WorkspaceProblem;
  /** A bank question: the finished answer is submitted and graded like practice. */
  graded: boolean;
  backHref: string;
  backLabel: string;
  nextHref: string | null;
  /** Lines saved from last time on this problem (empty: a fresh start). */
  initialLines?: string[];
}

/** What a finished last line looks like for this kind of problem. */
function doneWhen(problem: WorkspaceProblem): string {
  const letter = problem.variable ?? "x";
  if (problem.kind === "solve") return `When your last line is the answer, like $${letter} = 2$ or $${letter} = 3$, you are done.`;
  if (problem.kind === "evaluate") return "When your last line is a plain value, like $8$ or $\\frac{3}{4}$, you are done.";
  if (problem.kind === "inequality") return `When your last line has $${letter}$ on its own, like $${letter} > 10$ or $10 \\le ${letter} < 20$, you are done.`;
  if (problem.kind === "system") {
    const [first, second] = problem.find ?? ["x", "y"];
    return second ? `When you have found both $${first}$ and $${second}$, on one line or two, you are done.` : `When you have found $${first}$, you are done.`;
  }
  if (problem.goal === "factorise") return "When your last line is fully factorised, like $2(x + 1)(x - 3)$, you are done.";
  if (problem.goal === "expand") return "When there are no brackets left and like terms are collected, you are done.";
  return "When your last line is as simple as it can be, you are done.";
}

export function Workspace({ problem, graded, backHref, backLabel, nextHref, initialLines = [] }: WorkspaceProps) {
  const input = useRef<MathInputHandle>(null);
  const finish = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<string[]>(initialLines);
  const [resumed, setResumed] = useState(initialLines.length > 0);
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
  const queued = useRef(false);
  const stats = useRef({ hints: 0, slips: new Set<string>(), startedAt: 0 });

  useEffect(() => {
    stats.current.startedAt = Date.now();
    // Saved lines are checked afresh: the checker may have changed since they were written.
    if (initialLines.length > 0) recheck(initialLines);
    // Once, on opening; initialLines never changes for a mounted problem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const solved = Boolean(work?.solved);
  const locked = result !== null;
  const wrongIndex = work?.firstProblem ?? null;
  useDraftSaving(problem.ref, lines, locked);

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
    if (!latex || locked) return;
    // Enter pressed while the last line is still being checked: this one goes in as soon as that is done.
    if (checking) return void (queued.current = true);
    const next = editing === null ? [...lines, latex] : lines.map((line, i) => (i === editing ? latex : line));
    setEditing(null);
    setHint(null);
    input.current?.setValue("");
    recheck(next);
    input.current?.focus();
  }

  useEffect(() => {
    if (checking || !queued.current) return;
    queued.current = false;
    if (!solved) addLine();
    // Only the end of a check matters here; the draft is read as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking]);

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

  function startAgain() {
    setResumed(false);
    setEditing(null);
    setHint(null);
    setWork(null);
    setChecks([]);
    setLines([]);
    input.current?.setValue("");
    input.current?.focus();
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
          <div className="qc-aids">
            <CalculatorButton />
            <SketchIt link={problem.ref.startsWith("q:") ? { kind: "question", ref: problem.ref.slice(2) } : { kind: "workspace", ref: problem.ref }} />
          </div>
        </section>

        {resumed && lines.length > 0 && !locked && (
          <p className="mw-resumed">
            <ClockCounterClockwise size={16} aria-hidden />
            <span>Your working from last time is back, checked again.</span>
            <button type="button" className="mw-resumed__reset" onClick={startAgain}>
              Start again
            </button>
          </p>
        )}
        <section className="mw-sheet" aria-label="Working">
          <WorkLines start={problem.start} lines={lines} checks={checks} editing={editing} locked={locked} onEdit={edit} onRemove={remove} />

          {!locked && !solved && (
            <Compose
              input={input}
              kind={problem.kind}
              count={lines.length}
              editing={editing}
              draft={draft}
              checking={checking}
              onDraft={setDraft}
              onAdd={addLine}
              onCancelEdit={() => {
                setEditing(null);
                input.current?.setValue("");
              }}
            />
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
              answer={work?.answer ?? lines[lines.length - 1] ?? ""}
              solution={work?.solution}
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
            <li>
              {problem.kind === "system"
                ? "Write the equation you get from each step on its own line. Each one is checked against the two equations."
                : "Write one step per line. Each line is checked against the one before it."}
            </li>
            <li>A line that doesn&apos;t follow is marked, with the likely slip. Edit it, or remove it and try again.</li>
            {problem.kind === "inequality" && <li>Multiplying or dividing both sides by a negative number turns the sign round.</li>}
            <li>
              <MathText text={doneWhen(problem)} />
            </li>
          </ul>
        </section>
      </aside>
    </div>
  );
}

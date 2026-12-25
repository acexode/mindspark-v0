"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Calculator as CalcIcon, Flag } from "@phosphor-icons/react";
import { LogoMark } from "@/components/layout/sidebar";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { Calculator } from "./calculator";
import { Palette } from "./palette";
import { QuestionView } from "./question-view";
import type { Cursor, ExamSection } from "./types";
import { formatClock, useExamClock } from "./use-exam-clock";

type SaveAction = (id: string, answers: Record<string, string>, flagged: string[]) => Promise<{ ok: boolean }>;

interface Props {
  id: string;
  /** Shown in the bar, e.g. "Full UTME mock". */
  title: string;
  /** Named in the submit dialog's no-penalty advice: "the UTME", "WAEC". */
  examName: string;
  /** Server actions: UTME and SSCE each pass their own. */
  save: SaveAction;
  submit: SaveAction;
  /** What the real exam allows: JAMB gives a simple calculator on screen, WAEC and NECO let you bring a scientific one. */
  calculator?: "simple" | "scientific";
  /** Where the student lands after submitting. */
  reviewHref: string;
  candidate: string;
  sections: ExamSection[];
  deadline: string;
  serverNow: string;
  initialAnswers: Record<string, string>;
  initialFlagged: string[];
}

const KEYS: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };

export function MockExam({ id, title, examName, save: saveAction, submit, calculator = "simple", reviewHref, candidate, sections, deadline, serverNow, initialAnswers, initialFlagged }: Props) {
  const router = useRouter();
  const [cursor, setCursor] = useState<Cursor>({ section: 0, index: 0 });
  const [answers, setAnswers] = useState(initialAnswers);
  const [flagged, setFlagged] = useState(() => new Set(initialFlagged));
  const [calc, setCalc] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "offline">("saved");
  const [submitting, setSubmitting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const lastSent = useRef(0);
  const latest = useRef({ answers, flagged });
  latest.current = { answers, flagged };

  const section = sections[cursor.section];
  const question = section.questions[cursor.index];
  const total = useMemo(() => sections.reduce((n, s) => n + s.questions.length, 0), [sections]);
  const answeredCount = Object.keys(answers).length;

  const finish = useCallback(async () => {
    setSubmitting(true);
    const { answers: a, flagged: f } = latest.current;
    await submit(id, a, [...f]);
    router.replace(reviewHref);
  }, [id, reviewHref, router, submit]);

  const seconds = useExamClock(deadline, serverNow, finish);

  // Autosave shortly after any change, and as a backstop every 20 seconds.
  const save = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setSaveState("saving");
    const sent = ++lastSent.current;
    const { answers: a, flagged: f } = latest.current;
    const result = await saveAction(id, a, [...f]).catch(() => ({ ok: false }));
    // A later save is on its way and carries everything this one did, so what it says is what counts.
    if (sent !== lastSent.current) return;
    if (!result.ok) dirty.current = true;
    // Something answered while this was on its way isn't on the server yet.
    setSaveState(!result.ok ? "offline" : dirty.current ? "saving" : "saved");
  }, [id, saveAction]);
  useEffect(() => {
    // "Saved" is only ever said of what the server has.
    if (dirty.current) setSaveState("saving");
    const t = window.setTimeout(save, 1200);
    return () => window.clearTimeout(t);
  }, [answers, flagged, save]);
  useEffect(() => {
    const t = window.setInterval(save, 20_000);
    return () => window.clearInterval(t);
  }, [save]);

  const choose = useCallback(
    (optionId: string) => {
      dirty.current = true;
      setAnswers((cur) => ({ ...cur, [question.id]: optionId }));
    },
    [question.id],
  );
  const toggleFlag = useCallback(() => {
    dirty.current = true;
    setFlagged((cur) => {
      const next = new Set(cur);
      if (next.has(question.id)) next.delete(question.id);
      else next.add(question.id);
      return next;
    });
  }, [question.id]);
  const move = useCallback(
    (step: 1 | -1) =>
      setCursor((c) => {
        const i = c.index + step;
        if (i >= 0 && i < sections[c.section].questions.length) return { ...c, index: i };
        const s = c.section + step;
        if (s < 0 || s >= sections.length) return c;
        return { section: s, index: step === 1 ? 0 : sections[s].questions.length - 1 };
      }),
    [sections],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || calc || dialog.current?.open) return;
      if (e.target instanceof Element && e.target.closest("input, textarea")) return;
      const k = e.key.toLowerCase();
      if (k in KEYS && question.options?.[KEYS[k]]) choose(question.options[KEYS[k]].id);
      else if (k === "n" || e.key === "ArrowRight") move(1);
      else if (k === "p" || e.key === "ArrowLeft") move(-1);
      else if (k === "f") toggleFlag();
      else if (k === "s") dialog.current?.showModal();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [calc, choose, move, question, toggleFlag]);

  const last = cursor.section === sections.length - 1 && cursor.index === section.questions.length - 1;
  const urgency = seconds <= 300 ? "critical" : seconds <= 600 ? "warning" : undefined;
  const passage = question.passageId ? (section.passages[question.passageId] ?? null) : null;
  const unanswered = total - answeredCount;

  return (
    <div className="exam" style={{ "--s": section.accent } as CSSProperties}>
      <header className="exam__bar">
        <div className="exam__id">
          <span className="logo__mark" aria-hidden="true">
            <LogoMark size={18} />
          </span>
          <div>
            <b>{title}</b>
            <span>{candidate || "Candidate"} · {total} questions</span>
          </div>
        </div>
        <nav className="exam__tabs" aria-label="Subjects">
          {sections.map((s, i) => (
            <button
              type="button"
              key={s.subjectId}
              className="exam__tab"
              aria-current={i === cursor.section ? "true" : undefined}
              style={{ "--s": s.accent } as CSSProperties}
              onClick={() => setCursor({ section: i, index: 0 })}
            >
              {s.name}
              <span className="num">
                {s.questions.filter((q) => answers[q.id]).length}/{s.questions.length}
              </span>
            </button>
          ))}
        </nav>
        <div className="exam__right">
          <div className="exam__clock" data-urgency={urgency} role="timer" aria-label={`Time left ${formatClock(seconds)}`}>
            {formatClock(seconds)}
          </div>
          <button type="button" className="btn btn--primary" onClick={() => dialog.current?.showModal()} disabled={submitting}>
            Submit
          </button>
        </div>
      </header>

      <div className="exam__body">
        <main className="exam__main">
          <div className="exam__question" key={question.id}>
            <QuestionView
              question={question}
              passage={passage}
              number={cursor.index + 1}
              total={section.questions.length}
              selected={answers[question.id]}
              onSelect={choose}
            />
          </div>
          <footer className="exam__nav">
            <button type="button" className="btn btn--secondary" onClick={() => move(-1)} disabled={cursor.section === 0 && cursor.index === 0}>
              <ArrowLeft size={18} aria-hidden="true" /> Previous
            </button>
            <button type="button" className="btn btn--ghost exam__flag" aria-pressed={flagged.has(question.id)} onClick={toggleFlag}>
              <Flag size={18} weight={flagged.has(question.id) ? "fill" : "regular"} aria-hidden="true" />
              {flagged.has(question.id) ? "Flagged" : "Flag for review"}
            </button>
            {last ? (
              <button type="button" className="btn btn--primary" onClick={() => dialog.current?.showModal()}>
                Finish and submit
              </button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => move(1)}>
                {cursor.index === section.questions.length - 1 ? `Next: ${sections[cursor.section + 1].name}` : "Next"} <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
          </footer>
        </main>

        <aside className="exam__aside" aria-label="Question navigator">
          <Palette section={section} current={cursor.index} answers={answers} flagged={flagged} onJump={(index) => setCursor((c) => ({ ...c, index }))} />
          {calculator === "scientific" ? (
            <CalculatorButton exam className="btn btn--secondary btn--block" />
          ) : (
            <button type="button" className="btn btn--secondary btn--block" onClick={() => setCalc((v) => !v)} aria-expanded={calc}>
              <CalcIcon size={18} aria-hidden="true" /> Calculator
            </button>
          )}
          <div className="exam__keys" aria-label="Keyboard shortcuts">
            <span><kbd>A</kbd>–<kbd>D</kbd> answer</span>
            <span><kbd>N</kbd>/<kbd>P</kbd> next, previous</span>
            <span><kbd>F</kbd> flag · <kbd>S</kbd> submit</span>
          </div>
          <p className="exam__save" data-state={saveState}>
            {saveState === "saving" ? "Saving…" : saveState === "offline" ? "Not saved. Retrying…" : "All answers saved"}
          </p>
        </aside>
      </div>

      {calc && <Calculator onClose={() => setCalc(false)} />}

      <dialog ref={dialog} className="exam-dialog" aria-labelledby="submit-title">
        <h2 id="submit-title">{unanswered > 0 ? `${unanswered} question${unanswered === 1 ? "" : "s"} still unanswered` : "Ready to submit?"}</h2>
        <p>
          {unanswered > 0
            ? `A wrong answer costs nothing in ${examName}. Guess every one of them before you submit; a blank can only ever score zero.`
            : `You have answered all ${total} questions${flagged.size > 0 ? `, with ${flagged.size} flagged to check` : ""}.`}
        </p>
        <ul className="exam-dialog__subjects">
          {sections.map((s) => {
            const left = s.questions.filter((q) => !answers[q.id]).length;
            return (
              <li key={s.subjectId} style={{ "--s": s.accent } as CSSProperties}>
                <span className="utme-chip__dot" /> {s.name}
                <b className="num">{left === 0 ? "All answered" : `${left} left`}</b>
              </li>
            );
          })}
        </ul>
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()}>
            Keep working
          </button>
          <button type="button" className="btn btn--primary" disabled={submitting} onClick={finish}>
            {submitting ? "Marking…" : "Submit and see my score"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

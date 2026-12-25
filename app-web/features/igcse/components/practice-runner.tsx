"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { markIgcsePractice, saveIgcsePractice } from "@/features/igcse/server/practice-actions";
import { earnedOf, toggled } from "@/lib/domain/igcse/ticks";
import type { PartTicks } from "@/lib/domain/igcse/types";
import type { PracticeView } from "@/lib/server/igcse/view";
import { FormulaDialog, type PaperHelp } from "./formula-dialog";
import { MarkedQuestion } from "./marked-question";
import { QuestionForm } from "./question-form";

type Marked = NonNullable<PracticeView["marked"]>;

/** One question at a time: try it on paper, type the answers, see the marks and the working, claim the method marks. */
export function PracticeRunner({ view, nextHref, help }: { view: PracticeView; nextHref: string; help: PaperHelp }) {
  // Saving can redraw the page with the question after this one; this one stays until the student moves on.
  const [{ question, lesson, marked: before }] = useState(view);
  const [answers, setAnswers] = useState<Record<string, string>>(before?.answers ?? {});
  const [marked, setMarked] = useState<Marked | null>(before);
  const [ticks, setTicks] = useState<PartTicks>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const justMarked = marked !== null && marked !== before;
  useEffect(() => {
    if (justMarked) result.current?.focus();
  }, [justMarked]);

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    setProblem(null);
    setProblem(await work().catch(() => "That didn't go through. Check your connection and try again."));
    setBusy(false);
  };
  const mark = () =>
    run(async () => {
      const reply = await markIgcsePractice(question.id, answers);
      if (!reply.ok) return reply.message;
      if ("retype" in reply) {
        const first = Object.keys(reply.retype)[0]!;
        document.getElementById(`${first}/0`)?.focus();
        return "We can't read one of your answers yet, so nothing has been marked. The note under the box shows how to write it.";
      }
      setMarked({ answers, parts: reply.parts, tally: reply.tally });
      setSaved(reply.saved);
      return null;
    });
  const save = () =>
    run(async () => {
      const reply = await saveIgcsePractice(question.id, ticks);
      if (!reply.ok) return reply.message;
      setSaved(true);
      return null;
    });

  const total = question.parts.reduce((n, part) => n + part.marks, 0);
  const anything = Object.values(answers).some((text) => text.trim() !== "") || question.parts.some((p) => p.answer.kind === "written");
  const mine = marked ? earnedOf(marked.parts, ticks) : null;

  return (
    <div className="ig-practice">
      <div className="ig-practice__tools">
        <span>
          {total} {total === 1 ? "mark" : "marks"} · {question.calculator === "no" ? "no calculator, as in Paper 2" : "calculator allowed, as in Paper 4"}
        </span>
        <div>
          {question.calculator !== "no" && <CalculatorButton exam className="btn btn--ghost btn--sm" />}
          <FormulaDialog {...help} className="btn btn--ghost btn--sm" />
        </div>
      </div>

      <article className="ig-sheet question-card">
        {marked ? (
          <>
            <h2 ref={result} tabIndex={-1} className="ig-practice__score">
              {mine!.computer + mine!.ticked} of {total} marks
              {mine!.ticked > 0 && <small>{mine!.ticked} you ticked</small>}
            </h2>
            <MarkedQuestion question={question} parts={marked.parts} answers={marked.answers} ticks={ticks} onTick={saved ? undefined : (key, line) => setTicks((cur) => toggled(cur, key, line))} />
          </>
        ) : (
          <QuestionForm question={question} answers={answers} onChange={(box, text) => setAnswers((cur) => ({ ...cur, [box]: text }))} />
        )}
      </article>

      {problem && (
        <p className="banner banner--error" role="alert">
          {problem}
        </p>
      )}
      <div className="ig-actions">
        {!marked && (
          <button type="button" className="btn btn--primary" disabled={busy || !anything} onClick={() => void mark()}>
            {busy ? "Marking…" : "Mark my answer"}
          </button>
        )}
        {marked && !saved && (
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "I've ticked my marks"}
          </button>
        )}
        {marked && saved && (
          <Link className="btn btn--primary" href={nextHref as Route}>
            Next question
          </Link>
        )}
        {marked && lesson && (
          <Link className="btn btn--ghost" href={lesson.href as Route}>
            Lesson: {lesson.name}
          </Link>
        )}
        {!marked && <p className="ig-actions__note">Your working stays on your paper. You see the full working after marking.</p>}
        {marked && saved && <p className="ig-actions__note" role="status">Saved.</p>}
      </div>
    </div>
  );
}

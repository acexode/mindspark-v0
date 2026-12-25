"use client";

import { ArrowLeft, ArrowRight, Flag } from "@phosphor-icons/react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { LogoMark } from "@/components/layout/logo-mark";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { saveIgcseProgress, submitIgcsePaper } from "@/features/igcse/server/paper-actions";
import { Palette } from "@/features/utme/components/exam/palette";
import { formatClock, useExamClock } from "@/features/utme/components/exam/use-exam-clock";
import { useExamRecording } from "@/features/utme/components/exam/use-exam-recording";
import type { PublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { partName } from "@/lib/domain/igcse/boxes";
import { FormulaDialog, type PaperHelp } from "./formula-dialog";
import { checkAnswers } from "./paper-check";
import { QuestionForm } from "./question-form";

interface Props {
  id: string;
  title: string;
  subject: string;
  candidate: string;
  questions: PublicPaperQuestion[];
  outOf: number;
  calculator: boolean;
  /** Said once, on the first question: a paper made short by too few questions. */
  notice?: string;
  help: PaperHelp;
  /** Null for a printed paper being typed in: it has no clock. */
  clock: { deadline: string; serverNow: string } | null;
  initialAnswers: Record<string, string>;
  initialFlagged: string[];
}

function Clock({ deadline, serverNow, onExpire }: { deadline: string; serverNow: string; onExpire: () => void }) {
  const seconds = useExamClock(deadline, serverNow, onExpire);
  return (
    <div className="exam__clock" data-urgency={seconds <= 300 ? "critical" : seconds <= 600 ? "warning" : undefined} role="timer" aria-label={`Time left ${formatClock(seconds)}`}>
      {formatClock(seconds)}
    </div>
  );
}

/** A written paper on screen. The working is done on real paper; only the answers are typed. */
export function PaperExam({ id, title, subject, candidate, questions, outOf, calculator, notice, help, clock, initialAnswers, initialFlagged }: Props) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState(initialAnswers);
  const [flagged, setFlagged] = useState(() => new Set(initialFlagged));
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const latest = useRef({ answers, flagged });
  latest.current = { answers, flagged };
  const question = questions[index]!;
  const review = `/igcse/paper/${id}/review` as Route;

  const finish = useCallback(async () => {
    setSubmitting(true);
    setProblem(null);
    try {
      const result = await submitIgcsePaper(id, latest.current.answers, [...latest.current.flagged]);
      if (result.ok) return router.replace(review);
      setProblem(result.message ?? "That didn't go through. Try again.");
    } catch {
      setProblem("You seem to be offline. Your answers are still here: hand in again once you are connected.");
    }
    setSubmitting(false);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [id, review, router]);

  const { saveState, dirty } = useExamRecording({ id, questionId: question.id, answers, flagged, save: saveIgcseProgress });
  const type = useCallback(
    (box: string, text: string) => {
      dirty.current = true;
      setAnswers((cur) => ({ ...cur, [box]: text }));
    },
    [dirty],
  );
  const flag = () => {
    dirty.current = true;
    setFlagged((cur) => {
      const next = new Set(cur);
      if (!next.delete(question.id)) next.add(question.id);
      return next;
    });
  };
  const goTo = (to: number) => {
    dialog.current?.close();
    setIndex(to);
  };

  const check = useMemo(() => checkAnswers(questions, answers), [questions, answers]);
  const answered = useMemo(() => Object.fromEntries(questions.filter((q) => check.started.has(q.id)).map((q) => [q.id, "yes"])), [questions, check]);
  const section = useMemo(() => ({ subjectId: id, name: "Questions", accent: "", passages: {}, questions: questions.map((q) => ({ id: q.id, stem: q.stem, options: [] })) }), [id, questions]);
  const last = index === questions.length - 1;

  return (
    <div className="exam ig-exam">
      <header className="exam__bar">
        <div className="exam__id">
          <span className="logo__mark" aria-hidden="true">
            <LogoMark size={18} />
          </span>
          <div>
            <b>{title}</b>
            <span>
              {candidate || "Candidate"} · {subject}, {outOf} marks, {calculator ? "calculator allowed" : "no calculator"}
            </span>
          </div>
        </div>
        <span />
        <div className="exam__right">
          {clock && <Clock {...clock} onExpire={() => void finish()} />}
          <button type="button" className="btn btn--primary" onClick={() => dialog.current?.showModal()} disabled={submitting}>
            Hand in
          </button>
        </div>
      </header>

      <div className="exam__body">
        <main className="exam__main">
          <div className="exam__question" key={question.id}>
            {index === 0 && (
              <p className="ig-exam__advice">
                {calculator ? "" : "This paper is without a calculator."} {notice} {clock ? "Work on real paper, as you will in the exam, and type only your answers here. Keep your working: you need it to claim the method marks." : "Type in the answers from your paper. There is no clock."}
              </p>
            )}
            <QuestionForm question={question} number={index + 1} answers={answers} onChange={type} />
          </div>
          <footer className="exam__nav">
            <button type="button" className="btn btn--secondary" onClick={() => setIndex(index - 1)} disabled={index === 0}>
              <ArrowLeft size={18} aria-hidden="true" /> Previous
            </button>
            <button type="button" className="btn btn--ghost exam__flag" aria-pressed={flagged.has(question.id)} onClick={flag}>
              <Flag size={18} weight={flagged.has(question.id) ? "fill" : "regular"} aria-hidden="true" />
              {flagged.has(question.id) ? "Flagged" : "Come back to it"}
            </button>
            <button type="button" className="btn btn--primary" onClick={() => (last ? dialog.current?.showModal() : setIndex(index + 1))}>
              {last ? "Finish" : "Next"} {!last && <ArrowRight size={18} aria-hidden="true" />}
            </button>
          </footer>
        </main>

        <aside className="exam__aside" aria-label="Question list">
          <Palette section={section} current={index} answers={answered} flagged={flagged} onJump={setIndex} />
          {calculator && <CalculatorButton exam className="btn btn--secondary btn--block" />}
          <FormulaDialog {...help} />
          <p className="exam__save" data-state={saveState}>
            {saveState === "saving" ? "Saving…" : saveState === "offline" ? "Not saved. Retrying…" : "All answers saved"}
          </p>
        </aside>
      </div>

      <dialog ref={dialog} className="exam-dialog" aria-labelledby="ig-submit-title">
        <h2 id="ig-submit-title">Hand in your paper?</h2>
        {check.unread.length > 0 && (
          <div className="ig-exam__check">
            <p>We can&apos;t read {check.unread.length === 1 ? "one answer" : `${check.unread.length} answers`} yet. {check.unread.length === 1 ? "It won't" : "They won't"} lose marks for that: put {check.unread.length === 1 ? "it" : "them"} right now, or after you hand in.</p>
            <ul>
              {check.unread.map((u) => (
                <li key={`${u.index}${u.label}`}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => goTo(u.index)}>
                    Question {u.index + 1}
                    {partName(u.label)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {check.blank.length > 0 ? (
          <div className="ig-exam__check">
            <p>{check.blank.length === 1 ? "One question has" : `${check.blank.length} questions have`} an empty answer box. A sensible try can still earn a mark.</p>
            <ul>
              {check.blank.map((i) => (
                <li key={i}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => goTo(i)}>
                    Question {i + 1}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p>Every answer box is filled in.</p>
        )}
        <p>After you hand in, you see the working for every question and give yourself the method marks you have on your page.</p>
        {problem && (
          <p className="banner banner--error" role="alert">
            {problem}
          </p>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={submitting}>
            Keep working
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void finish()} disabled={submitting}>
            {submitting ? "Marking…" : "Hand in and mark"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

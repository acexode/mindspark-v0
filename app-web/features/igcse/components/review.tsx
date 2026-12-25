"use client";

import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { finishIgcseMarking, retypeIgcseAnswer, tickIgcseWorking } from "@/features/igcse/server/paper-actions";
import { earnedOf, toggled } from "@/lib/domain/igcse/ticks";
import type { ReviewView } from "@/lib/server/igcse/view";
import { MarkedQuestion } from "./marked-question";
import { SectionMarks } from "./section-marks";

interface Props {
  id: string;
  view: ReviewView;
  sectionNames: Record<string, string>;
}

/** Whether a question still needs the student: a line to tick, or an answer to type again. */
const needsMe = (q: ReviewView["questions"][number]) => q.parts.some((p) => p.mark.verdict === "unreadable" || (p.scheme?.tickable.length ?? 0) > 0);

/** The marked paper: the marks as they stand, then each question with its working, for the student to finish the marking. */
export function Review({ id, view, sectionNames }: Props) {
  // Each tick is saved, which can redraw the page: what is on screen stays the student's.
  const [initial] = useState(view);
  const [questions, setQuestions] = useState(initial.questions);
  const [answers, setAnswers] = useState(initial.answers);
  const [ticks, setTicks] = useState(initial.ticks);
  const [totals, setTotals] = useState({ tally: initial.tally, sections: initial.sections, finished: initial.finished });
  const [index, setIndex] = useState(() => Math.max(0, initial.finished ? 0 : initial.questions.findIndex(needsMe)));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLElement>(null);
  /** Changes go one after another, so the last tick is the last thing the server hears. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  type Reply = Awaited<ReturnType<typeof tickIgcseWorking>>;
  const send = <T extends Reply>(work: () => Promise<T | { ok: false; message: string }>) => {
    const job = queue.current.then(async () => {
      const reply = await work().catch(() => ({ ok: false as const, message: "Your last change wasn't saved. Check your connection and try it again." }));
      setProblem(reply.ok ? null : reply.message);
      if (reply.ok) setTotals({ tally: reply.tally, sections: reply.sections, finished: reply.finished });
      return reply;
    });
    queue.current = job;
    return job;
  };

  const current = questions[index]!;
  const { question } = current;
  const tick = (key: string, line: number) => {
    const next = toggled(ticks, key, line);
    setTicks(next);
    const mine = Object.fromEntries(current.parts.map((p) => [p.key, next[p.key] ?? []]));
    void send(() => tickIgcseWorking(id, question.id, mine)).then((reply) => {
      if (!reply.ok) setTicks((cur) => toggled(cur, key, line));
    });
  };
  const retype = async (label: string, typed: Record<string, string>) => {
    const reply = await send(() => retypeIgcseAnswer(id, question.id, label, typed));
    if (!reply.ok) {
      setProblem(null);
      return reply.message;
    }
    if ("part" in reply) setQuestions((cur) => cur.map((q) => (q.question.id === question.id ? { ...q, parts: q.parts.map((p) => (p.key === reply.part.key ? reply.part : p)) } : q)));
    setAnswers((cur) => ({ ...cur, ...typed }));
    return null;
  };
  const finish = async () => {
    setBusy(true);
    await send(() => finishIgcseMarking(id));
    setBusy(false);
  };
  const goTo = (to: number) => {
    setIndex(to);
    card.current?.scrollIntoView({ block: "start" });
  };

  const { tally, sections, finished } = totals;
  const earned = tally.computer + tally.ticked;
  return (
    <div className="ig-review">
      <section className="ig-total" aria-label="Your marks">
        <p className="ig-total__score" aria-live="polite">
          <b>{earned}</b> of {tally.outOf} marks
        </p>
        <p className="ig-total__how">
          Mindspark marked {tally.computer} right from your answers. {tally.ticked > 0 ? `You ticked ${tally.ticked} for your working.` : finished ? "You ticked none for your working." : "You haven't ticked any for your working yet."}
          {tally.waiting > 0 && ` ${tally.waiting} more ${tally.waiting === 1 ? "is" : "are"} waiting for an answer we couldn't read.`}
        </p>
        <SectionMarks sections={sections} names={sectionNames} />
        {!finished ? (
          <div className="ig-total__finish">
            <p>Go through the questions below with your paper beside you, and tick each line of working you have. Then finish: the marks can&apos;t be changed after that.</p>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void finish()}>
              {busy ? "Finishing…" : "I've finished marking"}
            </button>
          </div>
        ) : (
          <p className="ig-total__how" role="status">
            You have finished marking this paper.
          </p>
        )}
      </section>

      {problem && (
        <p className="banner banner--error" role="alert">
          {problem}
        </p>
      )}

      <nav className="ig-numbers" aria-label="Questions">
        {questions.map((q, i) => {
          const outOf = q.question.parts.reduce((n, p) => n + p.marks, 0);
          const got = earnedOf(q.parts, ticks);
          const sum = got.computer + got.ticked;
          return (
            <button key={q.question.id} type="button" aria-current={i === index ? "step" : undefined} aria-label={`Question ${i + 1}, ${sum} of ${outOf} marks`} data-full={sum === outOf || undefined} onClick={() => goTo(i)}>
              <b>{i + 1}</b>
              <span>
                {sum}/{outOf}
              </span>
            </button>
          );
        })}
      </nav>

      <article className="ig-sheet" ref={card}>
        <MarkedQuestion key={question.id} question={question} number={index + 1} parts={current.parts} answers={answers} ticks={ticks} onTick={finished ? undefined : tick} onRetype={finished ? undefined : retype} />
        <footer className="ig-review__nav">
          <button type="button" className="btn btn--secondary" disabled={index === 0} onClick={() => goTo(index - 1)}>
            <ArrowLeft size={18} aria-hidden="true" /> Previous
          </button>
          {current.lesson && (
            <Link className="btn btn--ghost" href={current.lesson.href as Route}>
              Lesson: {current.lesson.name}
            </Link>
          )}
          <button type="button" className="btn btn--secondary" disabled={index === questions.length - 1} onClick={() => goTo(index + 1)}>
            Next <ArrowRight size={18} aria-hidden="true" />
          </button>
        </footer>
      </article>
    </div>
  );
}

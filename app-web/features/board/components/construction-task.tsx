"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef } from "react";
import { ArrowRight, Check, Eye, Play } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicConstruction } from "@/lib/content/construction-schema";
import type { TargetReport } from "@/lib/domain/board/geometry/check";
import type { Checked, Step } from "../server/construction-actions";

interface Props {
  task: PublicConstruction;
  steps: Step[];
  /** A theory answer about this task is being written in another tab. */
  answering: boolean;
  asking: boolean;
  checking: boolean;
  verdict: Extract<Checked, { ok: true }> | null;
  problem: string | null;
  subtopicName: string;
  doneBefore: boolean;
  next: { href: string; title: string } | null;
  back: { href: string; label: string };
  onReveal(step: number): void;
  onCheck(): void;
  onWatch(): void;
  onRestart(): void;
}

/** The task in words: what to make, steps to look at one by one, and what the check found. */
export function ConstructionTask(props: Props) {
  const { task, steps, answering, asking, checking, verdict, problem } = props;
  const done = verdict?.result.status === "done" && !checking;
  return (
    <>
      <p className="bd-brief">
        <MathText text={task.brief} />
      </p>
      {answering && !done && (
        <p className="bd-answering">
          <strong>Your answer is safe in the other tab.</strong> The steps wait here until you have written it.
        </p>
      )}
      {done ? (
        <Finished {...props} />
      ) : (
        <>
          <Wants wants={task.wants} targets={checking ? null : (verdict?.result.targets ?? null)} />
          <button type="button" className="btn btn--primary btn--block" disabled={checking} onClick={props.onCheck}>
            {checking ? "Checking…" : "Check my construction"}
          </button>
          {problem && <p className="bd-form__problem" role="alert">{problem}</p>}
          {verdict && !checking && <NotYet verdict={verdict} answering={answering} onWatch={props.onWatch} />}
        </>
      )}

      {!answering && <Steps task={task} steps={steps} asking={asking} done={done} onReveal={props.onReveal} />}
    </>
  );
}

function Steps({ task, steps, asking, done, onReveal }: Pick<Props, "task" | "steps" | "asking" | "onReveal"> & { done: boolean }) {
  return (
    <section className="bd-steps" aria-labelledby="bd-steps-title">
      <h2 id="bd-steps-title">{done ? "The steps" : "Stuck? Look at one step at a time"}</h2>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <p>
              <MathText text={s.text} />
            </p>
            {s.objects.length > 0 && (
              <button type="button" onClick={() => onReveal(i + 1)}>
                <Eye size={16} aria-hidden /> Show or hide it on the board
              </button>
            )}
          </li>
        ))}
      </ol>
      {steps.length < task.stepCount && (
        <button type="button" className="btn btn--secondary btn--sm" disabled={asking} onClick={() => onReveal(steps.length + 1)}>
          {steps.length === 0 ? "Show the first step" : `Show step ${steps.length + 1} of ${task.stepCount}`}
        </button>
      )}
    </section>
  );
}

const STATE_WORDS: Record<TargetReport["state"], string> = { found: "Found", "by-eye": "By eye", missing: "Not yet", waiting: "" };

function Wants({ wants, targets }: { wants: string[]; targets: TargetReport[] | null }) {
  return (
    <ul className="bd-wants" aria-label="What to make">
      {wants.map((w, i) => {
        const state = targets?.[i]?.state ?? "waiting";
        return (
          <li key={w} data-state={state}>
            <span className="bd-wants__mark" aria-hidden>
              {state === "found" && <Check size={13} weight="bold" />}
            </span>
            <span>{w}</span>
            {STATE_WORDS[state] && <span className="bd-wants__word">{STATE_WORDS[state]}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function NotYet({ verdict, answering, onWatch }: { verdict: NonNullable<Props["verdict"]>; answering: boolean; onWatch(): void }) {
  const { status, targets } = verdict.result;
  if (status === "empty") return <Say title="Nothing to check yet" text={`Pick up the compasses and make a start.${answering ? "" : " If you are not sure how, look at the first step."}`} />;
  if (status === "by-eye")
    return (
      <Say title="It looks right, but it is not built yet" text="When the points moved, it came apart. That means something was placed by eye. Let it pass through a crossing of arcs instead, and it will hold.">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onWatch}>
          <Play size={16} weight="fill" aria-hidden /> Watch it again
        </button>
      </Say>
    );
  const first = targets.find((t) => t.state === "missing");
  const some = targets.some((t) => t.state === "found");
  return <Say title={some ? "Part of it is there" : "Not there yet"} text={first?.say ?? `Still to make: ${first?.what ?? "the rest of the drawing"}.`} />;
}

function Say({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="bd-say" role="status">
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}

function Finished({ task, verdict, answering, subtopicName, doneBefore, next, back, onWatch, onRestart }: Props) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  const finish = verdict?.finish;
  return (
    <div className="bd-finish">
      <h2 ref={head} tabIndex={-1}>
        It holds.
      </h2>
      <p>Its points were moved to {verdict?.result.tried} different places and it stayed true every time. Drag one yourself and watch.</p>
      {answering ? (
        <p className="bd-answering">
          <strong>Now write it down.</strong> Go back to your answer in the other tab and say what you did, in order. Once you have marked it, open this again from the question to see the steps and the reason.
        </p>
      ) : (
        <>
          <h3>Why it works</h3>
          <p className="bd-finish__why">
            <MathText text={finish?.why ?? ""} />
          </p>
        </>
      )}
      <p className="bd-finish__tip">
        <strong>In the exam.</strong> <MathText text={task.examTip} />
      </p>
      <p className="bd-finish__counts">
        {finish?.counted
          ? `Added to your progress in ${subtopicName}.`
          : finish?.guided && !doneBefore
            ? "You looked at every step this time, so it was practice. Do it once more without them and it goes on your record."
            : "This one is already on your record."}
      </p>
      <div className="bd-finish__go">
        {finish?.guided && !doneBefore ? (
          <button type="button" className="btn btn--primary" onClick={onRestart}>
            Try it without the steps
          </button>
        ) : next ? (
          <Link className="btn btn--primary" href={next.href as Route}>
            Next: {next.title} <ArrowRight size={18} aria-hidden />
          </Link>
        ) : (
          <Link className="btn btn--primary" href={back.href as Route}>
            {back.label}
          </Link>
        )}
        <button type="button" className="btn btn--ghost" onClick={onWatch}>
          <Play size={16} weight="fill" aria-hidden /> Watch again
        </button>
      </div>
    </div>
  );
}

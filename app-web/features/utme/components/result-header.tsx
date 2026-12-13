import Link from "next/link";
import type { CSSProperties } from "react";
import type { MockKind } from "@/lib/domain/utme/types";
import { SubjectIcon } from "./subject-icon";

interface SubjectResult {
  subjectId: string;
  name: string;
  accent: string;
  icon: string;
  score: number;
  correct: number;
  of: number;
  target: number | null;
}

interface Props {
  kind: MockKind;
  submittedAt: string;
  startedAt: string;
  deadline: string;
  total: number;
  maxTotal: number;
  answered: number;
  questions: number;
  previous: number | null;
  subjects: SubjectResult[];
}

const KIND: Record<MockKind, string> = { full: "Full UTME mock", subject: "Subject mock", diagnostic: "Diagnostic" };

function duration(fromIso: string, toIso: string): string {
  const mins = Math.max(1, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000));
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
}

/** The headline result: total, change since last time, and each subject against its target. */
export function ResultHeader({ kind, submittedAt, startedAt, deadline, total, maxTotal, answered, questions, previous, subjects }: Props) {
  const end = Date.parse(submittedAt) < Date.parse(deadline) ? submittedAt : deadline;
  const delta = previous === null ? null : total - previous;
  return (
    <section className="utme-hero result-hero" aria-labelledby="result-title">
      <div className="utme-hero__top">
        <div>
          <span className="utme-hero__label">
            {KIND[kind]} · {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(submittedAt))}
          </span>
          <div className="utme-hero__score" id="result-title">
            <b>{total}</b>
            <span>/ {maxTotal}</span>
          </div>
          <p className="utme-hero__range">
            {answered} of {questions} answered · {duration(startedAt, end)}
            {delta !== null && (
              <em className={delta >= 0 ? "result-up" : "result-down"}>
                {" "}
                · {delta >= 0 ? "+" : "−"}
                {Math.abs(delta)} on your last {kind === "full" ? "full mock" : kind}
              </em>
            )}
          </p>
        </div>
        <Link className="btn btn--secondary result-hero__back" href="/utme">
          Back to UTME
        </Link>
      </div>
      <div className="result-subjects">
        {subjects.map((s) => {
          const met = s.target !== null && s.score >= s.target;
          return (
            <div className="result-subject" key={s.subjectId} style={{ "--s": s.accent, "--p": s.score, "--t": s.target ?? 0 } as CSSProperties}>
              <div className="result-subject__head">
                <SubjectIcon name={s.icon} size={18} />
                <span>{s.name}</span>
              </div>
              <b className="num">{s.score}</b>
              <div className="result-subject__bar">
                <span className="result-subject__fill" />
                {s.target !== null && <span className="result-subject__target" />}
              </div>
              <small>
                {s.correct}/{s.of} correct
                {s.target !== null && <> · {met ? "target met" : `target ${s.target}`}</>}
              </small>
            </div>
          );
        })}
      </div>
    </section>
  );
}

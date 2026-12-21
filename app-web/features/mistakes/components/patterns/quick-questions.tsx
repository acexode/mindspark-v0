"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState } from "react";
import { ArrowRight, CheckCircle, Path, Wrench } from "@phosphor-icons/react";
import type { PublicQuestion } from "@/lib/content/schema";
import { MathText } from "@/components/ui/math-text";
import { QuestionCard } from "@/features/practice/components/question-card";
import type { AnswerResult } from "@/features/learning/server/answer-actions";
import type { PatternAnswerResult } from "@/features/mistakes/server/pattern-actions";
import { patternHref } from "./labels";

interface QuickQuestionsProps {
  id: string;
  name: string;
  mode: "check" | "follow-up";
  questions: PublicQuestion[];
  /** Answered before this visit (a check left half done). */
  answeredBefore: number;
  total: number;
  /** The pattern action with its id bound, graded on the server. */
  submit: NonNullable<React.ComponentProps<typeof QuestionCard>["submit"]>;
}

/** The three-question check, or one follow-up question. The verdict is shown only after the last answer. */
export function QuickQuestions({ id, name, mode, questions, answeredBefore, total, submit }: QuickQuestionsProps) {
  // Held from the first render: the page re-renders after each answer, and the list must not shift under the student.
  const [list] = useState(questions);
  const [index, setIndex] = useState(0);
  const [last, setLast] = useState<PatternAnswerResult | null>(null);
  const [outcome, setOutcome] = useState<PatternAnswerResult | null>(null);

  const current = list[index];
  const position = answeredBefore + index + 1;
  const decided = Boolean(last?.patternCheck?.verdict || last?.followUp);

  if (outcome) return <Outcome id={id} result={outcome} />;
  if (!current) return null;

  return (
    <section className="pt-quick" aria-labelledby="pt-quick-title">
      <header className="pt-quick__head">
        <span className="eyebrow">{mode === "check" ? "Quick check" : "Follow-up"}</span>
        <h1 id="pt-quick-title">
          <MathText text={name} />
        </h1>
        <p>
          {mode === "check"
            ? "Answer the way you normally would. There is no clock, and we only tell you what we found at the end."
            : "One question, to see whether the fix has stuck since last time."}
        </p>
        {total > 1 && (
          <ol className="pt-quick__dots" aria-label={`Question ${Math.min(position, total)} of ${total}`}>
            {Array.from({ length: total }, (_, i) => (
              <li key={i} data-state={i + 1 < position || (i + 1 === position && last) ? "done" : i + 1 === position ? "now" : "later"} />
            ))}
          </ol>
        )}
      </header>

      <QuestionCard key={current.id} question={current} submit={submit} onAnswered={(result: AnswerResult) => setLast(result as PatternAnswerResult)} />

      {last && (
        <button
          type="button"
          className="primary-action pt-quick__next"
          onClick={() => {
            if (decided || index + 1 >= list.length) setOutcome(last);
            else {
              setIndex(index + 1);
              setLast(null);
            }
          }}
        >
          {decided || index + 1 >= list.length ? "See what we found" : "Next question"}
        </button>
      )}
    </section>
  );
}

function Outcome({ id, result }: { id: string; result: PatternAnswerResult }) {
  const verdict = result.patternCheck?.verdict ?? null;
  const follow = result.followUp ?? null;
  const reason = result.patternReason;

  if (verdict === "dismissed") {
    return (
      <Verdict tone="good" icon={<CheckCircle size={28} weight="duotone" />} eyebrow="Check done" title="False alarm. You've got this one." reason={reason}>
        <Link className="btn btn--primary" href="/mistakes/patterns">
          Back to patterns <ArrowRight size={18} weight="bold" aria-hidden />
        </Link>
        <Link className="btn btn--ghost" href="/practice">
          Keep practising
        </Link>
      </Verdict>
    );
  }
  if (verdict === "confirmed") {
    return (
      <Verdict tone="work" icon={<Wrench size={28} weight="duotone" />} eyebrow="Check done" title="It is a pattern, and it is fixable." reason={reason}>
        <p className="pt-verdict__more">The fix takes about eight minutes: what goes wrong, the right way, then three questions. After that, one question in three days and another a week later.</p>
        <Link className="btn btn--primary" href={patternHref(id) as Route}>
          Start the fix <ArrowRight size={18} weight="bold" aria-hidden />
        </Link>
      </Verdict>
    );
  }
  if (follow === "resolved") {
    return (
      <Verdict tone="good" icon={<CheckCircle size={28} weight="duotone" />} eyebrow="Follow-up done" title="Put right. This one is behind you." reason={reason}>
        <Link className="btn btn--primary" href="/mistakes/patterns">
          See your patterns <ArrowRight size={18} weight="bold" aria-hidden />
        </Link>
      </Verdict>
    );
  }
  if (follow === "progress") {
    return (
      <Verdict tone="good" icon={<Path size={28} weight="duotone" />} eyebrow="Follow-up done" title="Right. That is one of two." reason={reason}>
        <Link className="btn btn--primary" href="/mistakes/patterns">
          Back to patterns <ArrowRight size={18} weight="bold" aria-hidden />
        </Link>
      </Verdict>
    );
  }
  return (
    <Verdict tone="work" icon={<Wrench size={28} weight="duotone" />} eyebrow="Follow-up done" title="Not this time, and that is fine." reason={reason}>
      <Link className="btn btn--primary" href={patternHref(id) as Route}>
        Look at the fix again <ArrowRight size={18} weight="bold" aria-hidden />
      </Link>
    </Verdict>
  );
}

function Verdict({ tone, icon, eyebrow, title, reason, children }: { tone: "good" | "work"; icon: React.ReactNode; eyebrow: string; title: string; reason?: string; children: React.ReactNode }) {
  return (
    <section className={`pt-verdict is-${tone}`} aria-live="polite">
      <span className="pt-verdict__icon" aria-hidden>
        {icon}
      </span>
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {reason && <p className="pt-verdict__reason">{reason}</p>}
      <div className="pt-verdict__actions">{children}</div>
    </section>
  );
}

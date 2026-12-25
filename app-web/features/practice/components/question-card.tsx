"use client";

import Link from "next/link";
import type { Route } from "next";
import { Function as FunctionIcon } from "@phosphor-icons/react";
import { submitAnswer, type AnswerResult } from "@/features/learning/server/answer-actions";
import { QuestionHelp } from "@/features/tutor/components/question-help";
import { SketchIt } from "@/features/board/components/sketch-it";
import { sketchHelps } from "@/lib/domain/board/sketchable";
import { ConstructionLink } from "@/features/board/components/construction-link";
import { ExperimentLink } from "@/features/labs/components/experiment-link";
import { QuestionCardView, type QuestionCardViewProps } from "./question-card-view";

interface QuestionCardProps extends Omit<QuestionCardViewProps<AnswerResult>, "submit" | "aidBefore" | "aidAfter" | "links" | "help"> {
  /** Where to work this question line by line, when it can be. Offered only before answering. */
  workspaceHref?: string;
  /**
   * A server action to grade with instead of `submitAnswer`, with the same shape (the misconception check binds its
   * id to one). It still grades on the server; the card never sees a key.
   */
  submit?: typeof submitAnswer;
}

/** A question with everything a connected student has beside it: the tutor, a sketch, the workspace, a practical. */
export function QuestionCard({ workspaceHref, submit = submitAnswer, ...card }: QuestionCardProps) {
  const { question, surface = "practice", compact = false, deferFeedback = false } = card;
  // A lesson's checks stay bare; homework's compact cards are full practice questions.
  const sketch = !deferFeedback && (surface === "homework" || surface === "notebook" || (surface === "practice" && !compact)) && sketchHelps(question);
  const working = surface === "practice" && !compact && Boolean(workspaceHref);

  return (
    <QuestionCardView
      {...card}
      submit={submit}
      aidBefore={
        working && (
          <Link className="qc-workspace-link" href={`${workspaceHref}?from=practice` as Route}>
            <FunctionIcon size={18} aria-hidden /> Work it out step by step
          </Link>
        )
      }
      aidAfter={sketch && <SketchIt key={question.id} link={{ kind: "question", ref: question.id }} />}
      links={(result) => (
        <>
          <ExperimentLink experiment={result.experiment} />
          <ConstructionLink construction={result.construction} />
        </>
      )}
      help={(answer) => <QuestionHelp questionId={question.id} subtopicId={question.subtopicId} surface="practice" answer={answer} />}
    />
  );
}

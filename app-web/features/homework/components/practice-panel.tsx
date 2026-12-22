"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState } from "react";
import { ArrowRight, Barbell } from "@phosphor-icons/react";
import { QuestionCard } from "@/features/practice/components/question-card";
import type { ItemView } from "@/lib/server/homework/view";
import { submitHomeworkAnswer } from "../server/actions";

/** Reviewed bank questions like the homework one, from its subtopic, graded as ordinary practice. */
export function PracticePanel({ sessionId, view, gamified }: { sessionId: string; view: ItemView; gamified: boolean }) {
  const { item, practice, subtopic } = view;
  const [answered, setAnswered] = useState<Record<string, boolean>>(item.practice?.answered ?? {});
  const done = Object.keys(answered).length;
  const right = Object.values(answered).filter(Boolean).length;

  if (!subtopic) {
    return (
      <div className="hw-empty">
        <p className="hw-empty__title">No practice for this one</p>
        <p>This question isn&apos;t matched to a lesson, so there are no reviewed questions like it to practise. Help and the working check still work.</p>
      </div>
    );
  }

  if (practice.length === 0) {
    return (
      <div className="hw-empty">
        <p className="hw-empty__title">No reviewed practice questions here yet</p>
        <p>
          {subtopic.name} has no reviewed questions that mark themselves yet. The lesson has worked examples you can try.
        </p>
        {subtopic.hasLesson && (
          <Link href={subtopic.href as Route} className="btn btn--secondary">
            Open the lesson <ArrowRight size={16} aria-hidden />
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="hw-practice">
      <div className="hw-warm__intro">
        <span className="hw-warm__icon" aria-hidden>
          <Barbell size={22} weight="duotone" />
        </span>
        <div>
          <h2 className="hw-panel-title">Practise questions like it</h2>
          <p className="hw-panel-lead">
            From {subtopic.name}. These are marked like any practice{gamified ? ", so they earn XP and" : " and"} count towards your mastery. Your homework
            question itself never does.
          </p>
        </div>
      </div>
      <ol className="hw-bank">
        {practice.map((question, i) => (
          <li key={question.id}>
            <p className="hw-bank__num">
              {i + 1} of {practice.length}
            </p>
            <QuestionCard
              question={question}
              compact
              surface="homework"
              submit={(questionId, answer, context) => submitHomeworkAnswer(sessionId, item.id, questionId, answer, context)}
              onAnswered={(result) => setAnswered((prev) => (question.id in prev ? prev : { ...prev, [question.id]: result.correct }))}
            />
          </li>
        ))}
      </ol>
      {done === practice.length && (
        <div className="hw-warm__end" role="status">
          <p>
            <strong>
              {right} of {practice.length} right.
            </strong>{" "}
            {right === practice.length ? "That's this idea well in hand." : "Look back at the explanations, then try your homework question again."}
          </p>
          {subtopic.hasLesson && (
            <Link href={subtopic.href as Route} className="btn btn--secondary">
              More on {subtopic.name} <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

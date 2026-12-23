"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useMemo, useState } from "react";
import type { Passage, PublicQuestion } from "@/lib/content/schema";
import { recordTopicPracticeScore, type TopicPracticeRecordResult } from "@/features/learning/server/actions";
import type { AnswerResult } from "@/features/learning/server/answer-actions";
import { advanceSelection, initialSelectionState, selectNextQuestion } from "@/lib/domain/assessment/grading";
import { stayOnPassage } from "@/lib/domain/assessment/passages";
import { shuffle } from "@/lib/domain/assessment/shuffle";
import { TOPIC_PRACTICE_UNLOCK_PERCENT } from "@/lib/domain/mastery/progression";
import { signedDelta } from "@/lib/domain/mastery/describe";
import { ScoreCelebration } from "@/components/ui/score-celebration";
import { NextOffer } from "./next-offer";
import { QuestionCard } from "./question-card";
import { WithPassage } from "./with-passage";
import { PatternCheckCard } from "@/features/mistakes/components/patterns/pattern-check-card";
import { StuckOffers } from "@/features/knowledge-graph/components/stuck-offers";

interface PracticeSessionProps {
  title: string;
  scopeLabel: string;
  questions: PublicQuestion[];
  backHref: string;
  subjectSlug: string;
  sessionLength?: number;
  /** The topic this session is on, for what is offered after a good one. */
  topicId?: string;
  /** When set, this session is the topic checkpoint that can unlock the next topic. */
  checkpointTopicId?: string;
  nextTopicName?: string | null;
  /** The next topic was already open (the placement check opened it), so clearing this one unlocks nothing new. */
  nextTopicOpen?: boolean;
  /** XP totals and score celebrations. Off for undergraduates. */
  gamified?: boolean;
  /** How much of this scope's bank the student has answered at least once. */
  coverage?: { answered: number; total: number; percent: number; complete: boolean };
  /** True when every question has been seen and the bank has reopened for revision. */
  revisiting?: boolean;
  /** Question id → its step-by-step workspace, for questions that can be worked line by line. */
  workspaceHrefs?: Record<string, string>;
  /** Passage id → passage, for questions about one. */
  passages?: Record<string, Passage>;
}

/** Enough answers, and enough of them right, for the topic to be worth taking further today. */
const wentWell = (answered: number, accuracy: number) => answered >= 5 && accuracy >= 70;

export function PracticeSession({
  title,
  scopeLabel,
  questions,
  backHref,
  subjectSlug,
  sessionLength = 8,
  topicId,
  checkpointTopicId,
  nextTopicName,
  nextTopicOpen = false,
  gamified = true,
  coverage,
  revisiting = false,
  workspaceHrefs,
  passages,
}: PracticeSessionProps) {
  // Shuffled after mount: a different random order on the server and the client would break hydration.
  const [pool, setPool] = useState<typeof questions | null>(null);
  // Shuffled once per session. A server action can re-render the page (setting a cookie does) with a re-ordered list
  // (unpractised first), and adopting it would swap the question the student just answered for another. The page
  // keys this component by its scope, so a different topic starts a new session.
  useEffect(() => setPool((prev) => prev ?? shuffle(questions)), [questions]);
  // From the session's own questions: answering the last unseen one re-renders the page with the whole bank again,
  // and a finished session would come back to life.
  const total = Math.min(sessionLength, pool?.length ?? questions.length);
  const [state, setState] = useState(() => initialSelectionState(1));
  const [results, setResults] = useState<AnswerResult[]>([]);
  /** Subtopics answered (and marked) this session: the summary offers Why am I stuck? for the ones left low. */
  const [touched, setTouched] = useState<string[]>([]);
  const [answeredCurrent, setAnsweredCurrent] = useState(false);
  const [checkpoint, setCheckpoint] = useState<TopicPracticeRecordResult | null>(null);

  const current = useMemo(
    () => (pool ? (selectNextQuestion(stayOnPassage(pool, state.answeredIds) as never, state) as PublicQuestion | null) : null),
    [pool, state],
  );

  // Not while the last answer is still on screen: its explanation comes before the summary.
  const finished = pool !== null && ((results.length >= total && !answeredCurrent) || current === null);
  /** Manual-review questions carry no correctness signal, so accuracy and the topic checkpoint exclude them. */
  const scoredResults = results.filter((r) => !r.pendingReview);
  const correctCount = scoredResults.filter((r) => r.correct).length;
  const accuracy = scoredResults.length > 0 ? Math.round((correctCount / scoredResults.length) * 100) : 0;

  useEffect(() => {
    if (!finished || !checkpointTopicId || scoredResults.length === 0) return;
    let cancelled = false;
    void recordTopicPracticeScore(checkpointTopicId, accuracy).then((result) => {
      if (!cancelled) setCheckpoint(result);
    });
    return () => {
      cancelled = true;
    };
  }, [finished, checkpointTopicId, scoredResults.length, accuracy]);

  function handleAnswered(result: AnswerResult) {
    setResults((prev) => [...prev, result]);
    if (current && !result.pendingReview) setTouched((prev) => (prev.includes(current.subtopicId) ? prev : [...prev, current.subtopicId]));
    setAnsweredCurrent(true);
  }

  function next() {
    if (!current) return;
    setState((prev) => advanceSelection(prev, current.id, results[results.length - 1]?.correct ?? false));
    setAnsweredCurrent(false);
  }

  if (!pool) {
    return (
      <section className="practice-session" aria-busy="true">
        <p className="sr-only">Loading questions…</p>
      </section>
    );
  }

  if (finished) {
    const masteryGain = results.reduce((sum, r) => sum + r.masteryDelta, 0);
    const xp = results.reduce((sum, r) => sum + r.xpAwarded, 0);
    const passed = checkpoint?.passed ?? accuracy >= TOPIC_PRACTICE_UNLOCK_PERCENT;

    return (
      <section className="practice-summary">
        <span className="eyebrow">Session complete</span>
        <h1>{title}</h1>
        {gamified && results.length > 0 && <ScoreCelebration percent={accuracy} />}
        <dl className="summary-stats">
          <div>
            <dt>Score</dt>
            <dd>
              {correctCount}/{scoredResults.length}
            </dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd>{accuracy}%</dd>
          </div>
          <div>
            <dt>Mastery</dt>
            <dd>{signedDelta(masteryGain)}</dd>
          </div>
          {gamified && (
            <div>
              <dt>XP</dt>
              <dd>+{xp}</dd>
            </div>
          )}
        </dl>

        {coverage && coverage.total > 0 && (
          <p className="coverage-note">
            {revisiting
              ? `You have answered all ${coverage.total} questions here at least once. These are repeats for revision.`
              : `${Math.min(coverage.answered + scoredResults.length, coverage.total)} of ${coverage.total} questions in this topic practised.`}
          </p>
        )}

        {checkpointTopicId && results.length > 0 && (
          <p className={`checkpoint-note ${passed ? "is-passed" : ""}`}>
            {passed
              ? nextTopicName
                ? `You scored ${accuracy}%. ${nextTopicOpen ? `${nextTopicName} comes next.` : `${nextTopicName} is now unlocked.`}`
                : `You scored ${accuracy}%. You have completed the last topic in this sequence.`
              : `You scored ${accuracy}%. Score at least ${TOPIC_PRACTICE_UNLOCK_PERCENT}% to ${nextTopicOpen ? "clear this topic" : "master this topic and unlock the next one"}.`}
          </p>
        )}

        <PatternCheckCard />
        <StuckOffers subtopicIds={touched} />
        {/* The checkpoint is recorded first, so a topic it has just cleared counts as mastered. */}
        {topicId && wentWell(scoredResults.length, accuracy) && (!checkpointTopicId || checkpoint) && <NextOffer topicId={topicId} />}

        <div className="summary-actions">
          <Link className="primary-action" href={backHref as Route}>
            Back to {scopeLabel}
          </Link>
          <Link className="secondary-action" href={`/quiz/${subjectSlug}/subject` as Route}>
            Try a timed quiz
          </Link>
          <Link className="secondary-action" href="/progress">
            See progress
          </Link>
        </div>
      </section>
    );
  }

  if (!current) return null;

  return (
    <section className="practice-session">
      <header className="practice-header">
        <div>
          <span className="eyebrow">{scopeLabel}</span>
          <h1>{title}</h1>
        </div>
        <div className="practice-counter">
          <span>
            Question {results.length + (answeredCurrent ? 0 : 1)} of {total} · Difficulty {state.difficulty}
          </span>
          {coverage && coverage.total > 0 && (
            <small>
              {revisiting
                ? `All ${coverage.total} questions covered — revising`
                : `${coverage.answered} of ${coverage.total} practised`}
            </small>
          )}
        </div>
      </header>

      <WithPassage question={current} passages={passages}>
        <QuestionCard key={current.id} question={current} onAnswered={handleAnswered} workspaceHref={workspaceHrefs?.[current.id]} />
      </WithPassage>

      {answeredCurrent && (
        <button type="button" className="primary-action" onClick={next}>
          {results.length >= total ? "Finish session" : "Next question"}
        </button>
      )}
    </section>
  );
}

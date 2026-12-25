"use client";

import { useEffect, useMemo, useState } from "react";
import type { PublicQuestion } from "@/lib/content/schema";
import { advanceSelection, initialSelectionState, selectNextQuestion } from "@/lib/domain/assessment/grading";
import { stayOnPassage } from "@/lib/domain/assessment/passages";
import { shuffle } from "@/lib/domain/assessment/shuffle";

/**
 * One run of practice: which question comes next, what was right, and when it is over. The same rules with a connection
 * (PracticeSession) and without one (the offline app).
 */
export function usePracticeRun<Q extends PublicQuestion, R extends { correct: boolean; pendingReview: boolean }>(questions: Q[], sessionLength: number) {
  // Shuffled after mount: a different random order on the server and the client would break hydration.
  const [pool, setPool] = useState<Q[] | null>(null);
  // Shuffled once per session. A server action can re-render the page (setting a cookie does) with a re-ordered list
  // (unpractised first), and adopting it would swap the question the student just answered for another. The page
  // keys this component by its scope, so a different topic starts a new session.
  useEffect(() => setPool((prev) => prev ?? shuffle(questions)), [questions]);
  // From the session's own questions: answering the last unseen one re-renders the page with the whole bank again,
  // and a finished session would come back to life.
  const total = Math.min(sessionLength, pool?.length ?? questions.length);
  const [state, setState] = useState(() => initialSelectionState(1));
  const [results, setResults] = useState<R[]>([]);
  /** Subtopics answered (and marked) this session: the summary offers Why am I stuck? for the ones left low. */
  const [touched, setTouched] = useState<string[]>([]);
  const [answeredCurrent, setAnsweredCurrent] = useState(false);

  const current = useMemo(
    () => (pool ? (selectNextQuestion(stayOnPassage(pool, state.answeredIds) as never, state) as Q | null) : null),
    [pool, state],
  );

  // Not while the last answer is still on screen: its explanation comes before the summary.
  const finished = pool !== null && ((results.length >= total && !answeredCurrent) || current === null);
  /** Manual-review questions carry no correctness signal, so accuracy and the topic checkpoint exclude them. */
  const scored = results.filter((r) => !r.pendingReview);
  const correct = scored.filter((r) => r.correct).length;
  const accuracy = scored.length > 0 ? Math.round((correct / scored.length) * 100) : 0;

  function answered(result: R) {
    setResults((prev) => [...prev, result]);
    if (current && !result.pendingReview) setTouched((prev) => (prev.includes(current.subtopicId) ? prev : [...prev, current.subtopicId]));
    setAnsweredCurrent(true);
  }

  function next() {
    if (!current) return;
    setState((prev) => advanceSelection(prev, current.id, results[results.length - 1]?.correct ?? false));
    setAnsweredCurrent(false);
  }

  return {
    ready: pool !== null,
    current,
    total,
    /** 1 for the first question, and unchanged while its answer is on screen. */
    number: results.length + (answeredCurrent ? 0 : 1),
    difficulty: state.difficulty,
    results,
    touched,
    answeredCurrent,
    finished,
    marked: scored.length,
    correct,
    accuracy,
    answered,
    next,
  };
}

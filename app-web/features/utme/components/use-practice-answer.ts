"use client";

import { useCallback, useEffect, useState } from "react";
import { useAsksConfidence } from "@/features/learning/components/confidence-context";
import type { Confidence } from "@/lib/domain/confidence/confidence";
import { sketchIsOpen } from "@/lib/utils/sketch-open";
import type { PublicPaperQuestion } from "@/lib/server/utme/bank";

const KEYS: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };

type Grade<F> = (questionId: string, optionId: string, confidence?: Confidence) => Promise<{ ok: true; feedback: F } | { ok: false; message: string }>;

/**
 * One untimed exam-prep practice question (UTME today's set, WAEC/NECO objective sets): pick, optionally say how
 * sure, then the server grades. About one question in five asks how sure, as in course practice; picking an option
 * then only selects it and a rating checks it. Keys A to D pick, 1 to 3 rate (in the chips), Enter or N moves on.
 * The keys rest while a sketch is open beside the question. The pace clock should stop while `waitingForRating`: rating is not answering time.
 */
export function usePracticeAnswer<F extends { correct: boolean }>(
  question: PublicPaperQuestion | undefined,
  grade: Grade<F>,
  onGraded: (feedback: F) => void,
  onError: (message: string) => void,
  /** Moves to the next question; called by `next` after the answer state is cleared. */
  advance: () => void,
) {
  const [selected, setSelected] = useState<string | undefined>();
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const [feedback, setFeedback] = useState<F | null>(null);
  const [busy, setBusy] = useState(false);
  const asks = useAsksConfidence(question?.id, "practice");

  const submit = useCallback(
    async (optionId: string, level?: Confidence) => {
      if (!question || feedback || busy) return;
      setSelected(optionId);
      if (level) setConfidence(level);
      setBusy(true);
      const r = await grade(question.id, optionId, level);
      setBusy(false);
      if (!r.ok) return onError(r.message);
      setFeedback(r.feedback);
      onGraded(r.feedback);
    },
    [busy, feedback, grade, onError, onGraded, question],
  );

  const pick = useCallback(
    (optionId: string) => {
      if (feedback || busy) return;
      if (asks) setSelected(optionId);
      else void submit(optionId);
    },
    [asks, busy, feedback, submit],
  );

  const rate = useCallback((level: Confidence) => (selected ? void submit(selected, level) : undefined), [selected, submit]);

  const next = useCallback(() => {
    setFeedback(null);
    setSelected(undefined);
    setConfidence(null);
    advance();
  }, [advance]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !question || sketchIsOpen()) return;
      const k = e.key.toLowerCase();
      if (!feedback && k in KEYS && question.options?.[KEYS[k]]) pick(question.options[KEYS[k]].id);
      else if (feedback && (e.key === "Enter" || k === "n")) next();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [feedback, next, pick, question]);

  /** The answer is in and only the rating is left. */
  const waitingForRating = asks && Boolean(selected) && !feedback;
  return { selected, confidence, feedback, busy, asks, pick, rate, next, waitingForRating };
}

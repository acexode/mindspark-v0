"use client";

import { ArrowsClockwise } from "@phosphor-icons/react";
import { swapQuestion } from "@/features/classes/server/teacher-actions";
import { useAction } from "./use-action";

export function SwapButton({ testId, questionId, number }: { testId: string; questionId: string; number: number }) {
  const { pending, error, run } = useAction();
  return (
    <span className="tch-swap">
      {error && <span role="alert">{error}</span>}
      <button type="button" className="btn btn--ghost btn--sm" disabled={pending} aria-label={`Swap question ${number} for another`} onClick={() => run(() => swapQuestion(testId, questionId))}>
        <ArrowsClockwise size={16} aria-hidden /> {pending ? "Swapping…" : "Swap"}
      </button>
    </span>
  );
}

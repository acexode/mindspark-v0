"use client";

import { useAction } from "@/features/classes/components/teacher/use-action";
import { leaveStep } from "@/features/schools/server/school-actions";

/** On from a step of the set-up: finished, or left for later. */
export function StepButtons({ schoolId, step, done, skip }: { schoolId: string; step: string; done?: string; skip?: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="tch-form__actions">
      {done && (
        <button type="button" className="btn btn--primary" disabled={pending} onClick={() => run(() => leaveStep(schoolId, step, "done"))}>
          {done}
        </button>
      )}
      {skip && (
        <button type="button" className="btn btn--ghost" disabled={pending} onClick={() => run(() => leaveStep(schoolId, step, "skipped"))}>
          {skip}
        </button>
      )}
      {error && <p className="field__error" role="alert">{error}</p>}
    </div>
  );
}

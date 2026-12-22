"use client";

import { startTest } from "@/features/classes/server/student-actions";
import { useAction } from "../teacher/use-action";

export function StartButton({ testId }: { testId: string }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <button type="button" className="btn btn--primary btn--lg" disabled={pending} onClick={() => run(() => startTest(testId))}>
        {pending ? "Starting…" : "Start the test"}
      </button>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

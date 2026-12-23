"use client";

import type { ReactNode } from "react";
import { Trash } from "@phosphor-icons/react";
import { closeTestNow, deleteTest, unsetTest } from "@/features/classes/server/teacher-actions";
import { plural } from "@/lib/domain/classes/labels";
import type { TestState } from "@/lib/domain/classes/schedule";
import { ConfirmButton } from "./confirm-button";
import { useAction } from "./use-action";

interface ControlsProps {
  testId: string;
  state: TestState;
  words: string;
  /** Closed for the class, but someone still has extra time. */
  waiting?: boolean;
  /** The button that adds time. */
  children?: ReactNode;
}

/** What a teacher can still do to a set test: take it back before it opens, add time, or close it early. */
export function TestControls({ testId, state, words, waiting, children }: ControlsProps) {
  const { pending, error, run } = useAction();
  return (
    <div className="tch-controls">
      <p>{words}</p>
      {state === "scheduled" && (
        <button type="button" className="btn btn--secondary" disabled={pending} onClick={() => run(() => unsetTest(testId))}>
          Change questions or times
        </button>
      )}
      {(state === "open" || waiting) && (
        <div className="tch-controls__do">
          {children}
          <ConfirmButton
            action={() => closeTestNow(testId)}
            className="btn btn--secondary"
            title={waiting ? "End the extra time now?" : "Close this test now?"}
            body={<p>Students still working stop where they are, and what they have saved is marked. {waiting ? "Results then appear for everyone." : "Nobody else can start, and you can't open it to the whole class again."}</p>}
            confirm={waiting ? "End it now" : "Close it now"}
          >
            {waiting ? "End it now" : "Close it now"}
          </ConfirmButton>
        </div>
      )}
      {error && <p className="field__error" role="alert">{error}</p>}
    </div>
  );
}

export function DeleteTestButton({ testId, title, taken, draft }: { testId: string; title: string; taken: number; draft?: boolean }) {
  return (
    <ConfirmButton
      action={() => deleteTest(testId)}
      className="btn btn--ghost btn--icon"
      label={draft ? "Throw this draft away" : "Delete this test"}
      title={draft ? "Throw this draft away?" : `Delete ${title}?`}
      body={draft ? <p>No student has seen it.</p> : <p>{plural(taken, "student's result", "students' results")} will be deleted, for you and for them. This can&apos;t be undone.</p>}
      confirm={draft ? "Throw it away" : "Delete the test"}
      danger
    >
      <Trash size={20} aria-hidden />
    </ConfirmButton>
  );
}

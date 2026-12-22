import type { TestState } from "@/lib/domain/classes/schedule";

const WORDS: Record<TestState, string> = { draft: "Draft", scheduled: "Waiting to open", open: "Open now", closing: "Closing", closed: "Results ready" };

export function StateTag({ state }: { state: TestState }) {
  return (
    <span className="tch-tag" data-state={state}>
      {WORDS[state]}
    </span>
  );
}

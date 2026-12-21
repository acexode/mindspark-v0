/**
 * The step-reveal state of a worked-example walkthrough, as a pure reducer the client drives.
 *
 * The student sees the problem, then presses for each step in turn. A predict step cannot be revealed by
 * pressing: the student picks an option, the server checks it, and the step arrives with the verdict, right or
 * wrong. Nothing here knows which option is right; that only comes back from the server in `predicted`.
 */

export type PublicStepKind = "shown" | "predict";

/** What the server returns for a pick: the verdict, and the step's own line and reason, now safe to show. */
export interface PredictOutcome {
  picked: string;
  correct: boolean;
  correctOptionId: string;
  math: string;
  why: string;
  misconception?: { id: string; name: string; explanation: string; remedies: Array<{ title: string; href: string }> };
}

export interface WalkState {
  /** How many steps are on screen, from the first. */
  shown: number;
  /** Server verdicts, by step index. */
  outcomes: Record<number, PredictOutcome>;
}

export type WalkPhase =
  /** The next step can be shown with a press. */
  | { kind: "reveal"; step: number }
  /** The next step is a predict step: pick an option first. */
  | { kind: "predict"; step: number }
  /** Every step is on screen. */
  | { kind: "done" };

export type WalkAction =
  | { type: "reveal" }
  | { type: "predicted"; step: number; outcome: PredictOutcome }
  | { type: "restart" };

export const START: WalkState = { shown: 0, outcomes: {} };

export function phaseOf(state: WalkState, kinds: readonly PublicStepKind[]): WalkPhase {
  if (state.shown >= kinds.length) return { kind: "done" };
  const step = state.shown;
  return kinds[step] === "predict" && !state.outcomes[step] ? { kind: "predict", step } : { kind: "reveal", step };
}

export function walkReducer(kinds: readonly PublicStepKind[]) {
  return (state: WalkState, action: WalkAction): WalkState => {
    const phase = phaseOf(state, kinds);
    switch (action.type) {
      case "reveal":
        // Pressing never skips a prediction, and never runs past the last step.
        return phase.kind === "reveal" ? { ...state, shown: state.shown + 1 } : state;
      case "predicted":
        // Only the step being asked about; a late or repeated answer changes nothing.
        if (phase.kind !== "predict" || phase.step !== action.step) return state;
        return { shown: action.step + 1, outcomes: { ...state.outcomes, [action.step]: action.outcome } };
      case "restart":
        return START;
    }
  };
}

export interface WalkSummary {
  steps: number;
  predicts: number;
  right: number;
  finished: boolean;
}

export function summarise(state: WalkState, kinds: readonly PublicStepKind[]): WalkSummary {
  const outcomes = Object.values(state.outcomes);
  return {
    steps: kinds.length,
    predicts: kinds.filter((k) => k === "predict").length,
    right: outcomes.filter((o) => o.correct).length,
    finished: phaseOf(state, kinds).kind === "done",
  };
}

/** A calm closing line: what the predictions showed, never a score to chase. */
export function closingLine(summary: WalkSummary): string {
  if (summary.predicts === 0) return "You have followed every step.";
  if (summary.right === summary.predicts) {
    return summary.predicts === 1 ? "You predicted the key step yourself." : "You predicted both key steps yourself.";
  }
  if (summary.right === 0) return "The key steps are worth another look. Go through it again when you are ready; it gets quicker.";
  return `You predicted ${summary.right} of ${summary.predicts} key steps yourself. Have another look at the one that caught you.`;
}

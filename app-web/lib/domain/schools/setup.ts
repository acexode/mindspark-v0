import type { School } from "./types";

/** Setting a school up: five steps, any of them skippable, carried on from wherever someone stopped. */
export const SETUP_STEPS = ["calendar", "classes", "subjects", "staff", "students"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export const isSetupStep = (value: unknown): value is SetupStep => (SETUP_STEPS as readonly unknown[]).includes(value);

/** These hold other people's details, so they wait until the school is approved. */
const AFTER_APPROVAL: readonly SetupStep[] = ["staff", "students"];

export type StepState = "done" | "skipped" | "todo" | "locked";
export interface SetupView {
  steps: Array<{ id: SetupStep; state: StepState }>;
  /** Where to carry on. Null when nothing can be done now. */
  next: SetupStep | null;
  finished: boolean;
}

export function setupView(school: Pick<School, "setup" | "status">, students: number): SetupView {
  const steps = SETUP_STEPS.map((id): { id: SetupStep; state: StepState } => {
    const mark = school.setup[id];
    if (mark === "done" || (id === "students" && students > 0)) return { id, state: "done" };
    if (school.status !== "approved" && AFTER_APPROVAL.includes(id)) return { id, state: "locked" };
    return { id, state: mark ?? "todo" };
  });
  return { steps, next: steps.find((s) => s.state === "todo")?.id ?? null, finished: steps.every((s) => s.state === "done" || s.state === "skipped") };
}

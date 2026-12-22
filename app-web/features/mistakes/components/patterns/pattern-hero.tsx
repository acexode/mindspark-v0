import { Check } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import type { MisconceptionState } from "@/lib/domain/misconceptions/types";

const STATUS_LABEL: Record<string, string> = {
  suspected: "A possible pattern",
  checking: "Being checked",
  confirmed: "A pattern we're working on",
  resolved: "Put right",
  dismissed: "False alarm",
};

type Step = { label: string; state: "done" | "now" | "later" };

/** Where the pattern is on its way: spotted, checked, fixed, followed up twice. */
export function journeySteps(state: MisconceptionState): Step[] {
  const s = state.status;
  const checked = s === "confirmed" || s === "resolved";
  const guided = Boolean(state.guidedOn) || s === "resolved";
  const firstFollowUp = s === "resolved" || state.rightInARow === 1;
  const at = (done: boolean, now: boolean): Step["state"] => (done ? "done" : now ? "now" : "later");
  return [
    { label: "Spotted", state: "done" },
    { label: "Checked", state: at(checked, s === "suspected" || s === "checking") },
    { label: "Fixed", state: at(guided, checked && !guided) },
    { label: "Follow-up 1", state: at(firstFollowUp, guided && !firstFollowUp) },
    { label: "Follow-up 2", state: at(s === "resolved", firstFollowUp && s !== "resolved") },
  ];
}

/** The pattern's page header, on the notebook's ink: what it is, in the student's words, and why we think so. */
export function PatternHero({ name, wording, state }: { name: string; wording: string; state: MisconceptionState }) {
  const dismissed = state.status === "dismissed";
  return (
    <header className={`mk-hero pt-hero pt-detail is-${state.status}`}>
      <div className="mk-hero__main">
        <span className="mk-hero__label">{STATUS_LABEL[state.status] ?? ""}</span>
        <h1>
          <MathText text={name} />
        </h1>
        <p className="pt-detail__wording">
          <MathText text={wording} />
        </p>
        <p className="mk-hero__note">
          <strong>{dismissed ? "What the check found: " : "Why: "}</strong>
          {state.reason}
        </p>
      </div>
      {!dismissed && (
        <ol className="pt-journey" aria-label="Progress on this pattern">
          {journeySteps(state).map((step) => (
            <li key={step.label} data-state={step.state} aria-current={step.state === "now" ? "step" : undefined}>
              <span className="pt-journey__dot" aria-hidden>
                {step.state === "done" && <Check size={11} weight="bold" />}
              </span>
              <span>
                {step.label}
                <span className="sr-only">{step.state === "done" ? " (done)" : step.state === "now" ? " (next)" : ""}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </header>
  );
}

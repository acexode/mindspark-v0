import type { ReactNode } from "react";
import { Check, LockSimple } from "@phosphor-icons/react/dist/ssr";

type State = "locked" | "current" | "done";

interface SectionProps {
  step: number;
  title: string;
  state: State;
  lockedNote?: string;
  children: ReactNode;
}

/** One stage of the practical, numbered down a rail. A locked stage shows only what opens it. */
export function LabSection({ step, title, state, lockedNote, children }: SectionProps) {
  return (
    <section className="lab-stage" data-state={state} aria-labelledby={`lab-stage-${step}`}>
      <span className="lab-stage__num" aria-hidden>
        {state === "done" ? <Check size={16} weight="bold" /> : state === "locked" ? <LockSimple size={15} weight="bold" /> : step || "•"}
      </span>
      <div className="lab-stage__body">
        <h2 id={`lab-stage-${step}`} className="lab-stage__title">
          {title}
          {state === "locked" && <span className="sr-only"> (not open yet)</span>}
        </h2>
        {state === "locked" ? <p className="lab-stage__locked">{lockedNote}</p> : children}
      </div>
    </section>
  );
}

/** The four stages at a glance, for orientation at the top of the page. */
export function LabSteps({ steps }: { steps: Array<{ name: string; done: boolean }> }) {
  const current = steps.findIndex((s) => !s.done);
  return (
    <ol className="lab-steps" aria-label="Stages of the practical">
      {steps.map((s, i) => (
        <li key={s.name} data-state={s.done ? "done" : i === current ? "current" : "todo"} aria-current={i === current ? "step" : undefined}>
          <span className="lab-steps__dot" aria-hidden>{s.done ? <Check size={12} weight="bold" /> : i + 1}</span>
          {s.name}
        </li>
      ))}
    </ol>
  );
}

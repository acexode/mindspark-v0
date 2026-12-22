import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Lab, LabEngineName } from "@/lib/content/lab-schema";
import { labHref } from "@/lib/content/labs";
import { bestByLab } from "@/lib/domain/labs/state";
import type { LabState } from "@/lib/domain/labs/types";

interface Props {
  labs: Lab[];
  state: LabState;
  /** "subject" on a subject page, "topic" on a topic page (smaller heading, shorter intro). */
  place: "subject" | "topic";
}

/** Virtual practicals for a subject or topic: what each is, how long it takes, and where the student is with it. */
export function LabsSection({ labs, state, place }: Props) {
  if (labs.length === 0) return null;
  const best = bestByLab(state);
  return (
    <section id="labs" className="labs-section" data-place={place} aria-labelledby="labs-title">
      <div className="labs-section__head">
        <h2 id="labs-title">{place === "subject" ? "Practicals" : "Practical for this topic"}</h2>
        <p>
          {place === "subject"
            ? "Virtual versions of the experiments WAEC and NECO set. Your readings are your own, checked against the apparatus, then plotted and marked."
            : "Do the experiment here: real readings, your own graph, marked like the practical paper."}
        </p>
      </div>
      <ul className="labs-grid">
        {labs.map((lab) => {
          const done = best.get(lab.id);
          const active = Boolean(state.active[lab.id]);
          return (
            <li key={lab.id}>
              <Link className="lab-card" href={labHref(lab) as Route}>
                <span className="lab-card__glyph" aria-hidden>
                  <EngineGlyph engine={lab.setup.engine} />
                </span>
                <span className="lab-card__text">
                  <span className="lab-card__title">{lab.title}</span>
                  <span className="lab-card__summary">{lab.summary}</span>
                  <span className="lab-card__meta">
                    <span>About {lab.minutes} min</span>
                    <span aria-hidden>·</span>
                    <span>{lab.examinedBy.join(", ")}</span>
                  </span>
                </span>
                <span className="lab-card__status" data-state={done ? "done" : active ? "active" : "new"}>
                  {done ? `Best ${done.percent}%` : active ? "In progress" : "Not tried"}
                  <ArrowRight size={16} aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Line drawings of each engine's apparatus, in the card's ink. */
function EngineGlyph({ engine }: { engine: LabEngineName }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (engine === "pendulum") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 5h28M20 5v4" {...common} />
        <path d="M20 9 L27 30" {...common} />
        <circle cx="28" cy="32" r="3.6" {...common} />
        <path d="M14 30.5a14 14 0 0 1 -1 -4" {...common} strokeDasharray="1.5 2.5" />
      </svg>
    );
  }
  if (engine === "dc-circuit") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 10h10M20 10h14v20H6V10" {...common} />
        <path d="M16 6v8M19 8v4" {...common} />
        <circle cx="20" cy="30" r="4.5" {...common} fill="var(--surface)" />
        <path d="M18.2 31.6l1.8-4 1.8 4M18.8 30.4h2.4" {...common} strokeWidth={1.4} />
      </svg>
    );
  }
  if (engine === "osmosis") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M11 5h18M13 5v26a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V5" {...common} />
        <path d="M13 13h14" {...common} strokeWidth={1.4} />
        <path d="M17.5 31q-1.5-5 .5-13h4.500q-2 7-.5 13z" {...common} strokeWidth={1.6} />
      </svg>
    );
  }
  if (engine === "optics") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M20 6q7 14 0 28q-7-14 0-28z" {...common} />
        <path d="M3 13h17L36 27M3 13l33 14" {...common} strokeWidth={1.4} />
        <path d="M3 9v11" {...common} />
      </svg>
    );
  }
  if (engine === "spring") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 4h22M17 4v3l5 2-10 3 10 3-10 3 10 3-5 2v4" {...common} />
        <path d="M11 27h12v8H11z" {...common} />
        <path d="M32 6v28M29 10h3M29 16h3M29 22h3M29 28h3" {...common} strokeWidth={1.4} />
      </svg>
    );
  }
  if (engine === "salt-analysis") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M13 9h14M15 9v20a5 5 0 0 0 10 0V9" {...common} />
        <path d="M15 20h10" {...common} strokeWidth={1.4} />
        <path d="M17.5 29q1.5-2.5 3 0t2.5-.5" {...common} strokeWidth={1.4} />
        <path d="M20 1.5v4" {...common} strokeDasharray="1.5 2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" width="40" height="40">
      <path d="M18 3h4v20l-1 3h-2l-1-3z" {...common} />
      <path d="M18 8h2M18 12h2M18 16h2" {...common} strokeWidth={1.4} />
      <path d="M17 29h6v2l6 5H11l6-5z" {...common} />
    </svg>
  );
}

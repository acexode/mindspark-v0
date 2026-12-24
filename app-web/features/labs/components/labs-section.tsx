import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Lab } from "@/lib/content/lab-schema";
import { labHref } from "@/lib/content/labs";
import { bestByLab } from "@/lib/domain/labs/state";
import type { LabState } from "@/lib/domain/labs/types";
import { EngineGlyph } from "./engine-glyph";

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

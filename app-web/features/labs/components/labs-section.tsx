import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Lab } from "@/lib/content/lab-schema";
import { labHref } from "@/lib/content/labs";
import { unfinishedFirst, type TopicOrder } from "@/lib/domain/labs/listing";
import type { LabState } from "@/lib/domain/labs/types";
import { EngineGlyph } from "./engine-glyph";
import { LabsList } from "./labs-list";

/** Up to this many are shown as cards; more, on a subject page, become a list by topic. */
const CARDS_UP_TO = 4;

interface Props {
  labs: Lab[];
  state: LabState;
  /** "subject" on a subject page, "topic" on a topic page (smaller heading, shorter intro). */
  place: "subject" | "topic";
  /** The subject's topics, to group a long list by. */
  topics?: readonly TopicOrder[];
}

/** Virtual practicals for a subject or topic: what each is, how long it takes, and where the student is with it. */
export function LabsSection({ labs, state, place, topics }: Props) {
  if (labs.length === 0) return null;
  const long = topics !== undefined && labs.length > CARDS_UP_TO;
  return (
    <section id="labs" className="labs-section" data-place={place} aria-labelledby="labs-title">
      <div className="labs-section__head">
        <h2 id="labs-title">{place === "subject" ? "Practicals" : labs.length === 1 ? "Practical for this topic" : "Practicals for this topic"}</h2>
        <p>
          {place === "subject"
            ? "Virtual versions of the experiments WAEC and NECO set. Your readings are your own, checked against the apparatus, then plotted and marked."
            : "Do the experiment here: your own readings and results, marked like the practical paper."}
        </p>
      </div>
      {long ? <LabsList labs={labs} state={state} topics={topics} /> : <LabCards labs={labs} state={state} />}
    </section>
  );
}

function LabCards({ labs, state }: Pick<Props, "labs" | "state">) {
  return (
    <ul className="labs-grid">
      {unfinishedFirst(labs, state).map(({ lab, progress, best }) => (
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
            <span className="lab-card__status" data-state={progress}>
              {progress === "done" ? `Best ${best}%` : progress === "active" ? "In progress" : "Not started"}
              <ArrowRight size={16} aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

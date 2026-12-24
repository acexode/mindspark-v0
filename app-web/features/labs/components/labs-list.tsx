import Link from "next/link";
import type { Route } from "next";
import { CaretRight, Check, Clock, Play } from "@phosphor-icons/react/dist/ssr";
import type { Lab } from "@/lib/content/lab-schema";
import { labHref } from "@/lib/content/labs";
import { groupLabs, lastBegun, type LabEntry, type TopicOrder } from "@/lib/domain/labs/listing";
import type { LabState } from "@/lib/domain/labs/types";
import { EngineGlyph } from "./engine-glyph";

interface Props {
  labs: Lab[];
  state: LabState;
  topics: readonly TopicOrder[];
}

/** A subject's many practicals as one ruled list, topic by topic, with what is left to do standing out. */
export function LabsList({ labs, state, topics }: Props) {
  const groups = groupLabs(labs, state, topics);
  const done = groups.flatMap((g) => g.entries).filter((e) => e.progress === "done").length;
  const last = lastBegun(labs, state);
  return (
    <>
      <div className="labs-bar">
        <p className="labs-bar__count">
          <strong className="num">{done}</strong> of <span className="num">{labs.length}</span> done
        </p>
        {done > 0 && done < labs.length && (
          <label className="labs-bar__left">
            <input type="checkbox" /> Hide the ones I have done
          </label>
        )}
        {last && (
          <Link className="btn btn--primary labs-bar__go" href={labHref(last) as Route}>
            <Play size={16} weight="fill" aria-hidden /> <span>Carry on with {last.title}</span>
          </Link>
        )}
      </div>
      <div className="labs-list">
        {groups.map((g) => (
          <section key={g.topicId || "more"} className="labs-group" data-done={g.done || undefined} aria-label={g.name}>
            <h3>{g.name}</h3>
            <ul>
              {g.entries.map((entry) => (
                <Row key={entry.lab.id} entry={entry} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function Row({ entry: { lab, progress, best } }: { entry: LabEntry<Lab> }) {
  return (
    <li data-state={progress}>
      <Link className="labs-row" href={labHref(lab) as Route}>
        <span className="labs-row__glyph" aria-hidden>
          <EngineGlyph engine={lab.setup.engine} />
        </span>
        <span className="labs-row__text">
          <span className="labs-row__title">{lab.title}</span>
          <span className="labs-row__summary">{lab.summary}</span>
        </span>
        <span className="labs-row__minutes">
          <Clock size={14} aria-hidden /> <span className="num">{lab.minutes}</span> min
        </span>
        <span className="labs-row__status">
          <span className="labs-row__mark" aria-hidden>
            {progress === "done" && <Check size={12} weight="bold" />}
          </span>
          <span>
            {progress === "done" ? "Done" : progress === "active" ? "In progress" : "Not started"}
            {best !== null && <em className="num">Best {best}%</em>}
          </span>
        </span>
        <CaretRight size={16} className="labs-row__go" aria-hidden />
      </Link>
    </li>
  );
}

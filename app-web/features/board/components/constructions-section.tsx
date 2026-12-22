import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CheckCircle } from "@phosphor-icons/react/dist/ssr";
import type { Construction } from "@/lib/content/construction-schema";
import { constructionHref } from "@/lib/content/constructions";
import { readConstructions } from "@/lib/domain/board/constructions";

import { ConstructionFigure } from "./construction-figure";

interface Props {
  tasks: Construction[];
  /** `StudentProfile.constructions`, as stored. */
  state: unknown;
  /** Show the next few only, with a link to the rest. */
  more?: { count: number; href: string };
  title?: string;
}

/** Ruler-and-compasses tasks, each shown by the figure it ends with. Ones still to do come first. */
export function ConstructionsSection({ tasks, state, more, title = "Ruler and compasses" }: Props) {
  if (tasks.length === 0) return null;
  const records = readConstructions(state);
  // On its own page this is the title of the page; elsewhere it is one section of many.
  const Heading = more ? "h2" : "h1";
  const done = tasks.filter((t) => records[t.id]?.doneOn).length;
  const shown = more ? [...tasks].sort((a, b) => Number(Boolean(records[a.id]?.doneOn)) - Number(Boolean(records[b.id]?.doneOn)) || a.order - b.order).slice(0, more.count) : tasks;
  return (
    <section id="constructions" className="bd-tasks" aria-labelledby="constructions-title">
      <div className="bd-tasks__head">
        <div>
          <Heading id="constructions-title">{title}</Heading>
          <p>The constructions exams ask for, done with a ruler and compasses on screen. Your drawing is checked by moving its points, so it has to be built, not guessed.</p>
        </div>
        {more && tasks.length > more.count && (
          <Link className="btn btn--ghost" href={more.href as Route}>
            All {tasks.length} <ArrowRight size={18} aria-hidden />
          </Link>
        )}
        {!more && (
          <p className="bd-tasks__count">
            <strong>{done}</strong> of {tasks.length} done
          </p>
        )}
      </div>
      <ul className="bd-tasks__grid">
        {shown.map((t) => {
          const record = records[t.id];
          return (
            <li key={t.id}>
              <Link className="bd-task-card" href={constructionHref(t) as Route}>
                <ConstructionFigure task={t} />
                <span className="bd-task-card__title">{t.title}</span>
                <span className="bd-task-card__meta" data-done={record?.doneOn ? true : undefined}>
                  {record?.doneOn ? (
                    <>
                      <CheckCircle size={16} weight="fill" aria-hidden /> Done
                    </>
                  ) : record?.guidedOn ? (
                    "Done with the steps. Try it without."
                  ) : (
                    `About ${t.minutes} min`
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

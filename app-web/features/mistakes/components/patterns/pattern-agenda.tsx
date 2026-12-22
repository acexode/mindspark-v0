import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Path } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import type { agendaFor } from "@/lib/server/misconceptions/service";
import { agendaLabel } from "./labels";
import { HomeAlsoLine, type HomeAlso } from "@/features/home/components/home-also";

type Agenda = ReturnType<typeof agendaFor>;

/** Home: the single most urgent pattern item, in the same strip shape as the notebook's. Nothing when there is none. */
export function PatternStrip({ items, also }: { items: Agenda; also?: HomeAlso }) {
  const item = items[0];
  if (!item) return null;
  const label = agendaLabel(item.kind);
  const strip = (
    <Link className="mk-strip pt-strip" href={label.href(item.id) as Route}>
      <span className="mk-strip__icon" aria-hidden>
        <Path size={20} weight="duotone" />
      </span>
      <span className="mk-strip__text">
        <strong>
          {label.eyebrow}: <MathText text={item.pattern.name} />
        </strong>
        <small>
          {item.reason}
          {items.length > 1 && ` ${items.length - 1} more on the Patterns tab.`}
        </small>
      </span>
      <span className="mk-strip__go">
        {label.action} <ArrowRight size={16} weight="bold" aria-hidden />
      </span>
    </Link>
  );
  if (!also) return strip;
  return (
    <div className="home-focus">
      {strip}
      <HomeAlsoLine also={also} />
    </div>
  );
}

/** Planner: pattern work for today, above the planned sessions (it is ranked above ordinary review). */
export function PatternPlanItems({ items }: { items: Agenda }) {
  if (items.length === 0) return null;
  return (
    <ol className="plan-sessions pt-plan" aria-label="Patterns to work on today">
      {items.map((item) => {
        const label = agendaLabel(item.kind);
        return (
          <li key={item.id} className="plan-session">
            <span className="plan-session__n pt-plan__mark" aria-hidden>
              <Path size={16} weight="bold" />
            </span>
            <div className="plan-session__body">
              <p className="plan-session__kicker">
                {label.eyebrow} · {item.pattern.subjectName} · {item.minutes} min
              </p>
              <h3 className="plan-session__title">
                <MathText text={item.pattern.name} />
              </h3>
              <p className="plan-session__why">{item.reason}</p>
            </div>
            <div className="plan-session__side">
              <Link className="btn btn--secondary btn--sm plan-session__go" href={label.href(item.id) as Route}>
                {label.action} <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

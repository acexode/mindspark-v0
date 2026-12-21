import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CheckCircle, MagnifyingGlass, Path, Wrench } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PatternRow, PatternsView } from "@/lib/server/misconceptions/view";
import { agendaLabel, patternHref } from "./labels";

/** The Patterns tab: what is being checked, what is being worked on, and what has been put right. */
export function PatternsOverview({ view }: { view: PatternsView }) {
  const empty = view.suspected.length + view.confirmed.length + view.resolved.length === 0;
  return (
    <>
      <PatternsHero view={view} empty={empty} />
      {empty ? null : (
        <div className="pt-groups">
          <PatternGroup title="Being checked" note="Spotted more than once. A quick check tells us whether it is a habit." rows={view.suspected} icon={MagnifyingGlass} />
          <PatternGroup title="Working on" note="Checked and real. Each has a short fix, then follow-ups a few days apart." rows={view.confirmed} icon={Wrench} />
          <PatternGroup title="Put right" note="Follow-ups right on two different days. These stay here: you earned them." rows={view.resolved} icon={CheckCircle} />
        </div>
      )}
    </>
  );
}

function PatternsHero({ view, empty }: { view: PatternsView; empty: boolean }) {
  const stats = (
    <dl className="mk-hero__stats">
      <div>
        <dt>Working on</dt>
        <dd className="num">{view.confirmed.length}</dd>
      </div>
      <div>
        <dt>Put right</dt>
        <dd className="num">{view.resolved.length}</dd>
      </div>
    </dl>
  );

  if (view.next) {
    const label = agendaLabel(view.next.kind);
    return (
      <div className="mk-hero pt-hero">
        <div className="mk-hero__main">
          <span className="mk-hero__label">
            <Path size={16} weight="bold" aria-hidden /> {label.eyebrow}
          </span>
          <h2>
            <MathText text={view.next.pattern.name} />
          </h2>
          <p className="mk-hero__note">{view.next.reason} About {view.next.minutes} {view.next.minutes === 1 ? "minute" : "minutes"}.</p>
          <Link className="btn btn--primary mk-hero__cta" href={label.href(view.next.id) as Route}>
            {label.action} <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
        </div>
        {stats}
      </div>
    );
  }

  return (
    <div className="mk-hero is-calm pt-hero">
      <div className="mk-hero__main">
        <span className="mk-hero__label">
          <Path size={16} weight="bold" aria-hidden /> {empty ? "No patterns yet" : "Nothing to do today"}
        </span>
        <h2>{empty ? "One slip is just a slip." : view.resolved.length > 0 && view.confirmed.length === 0 ? "Every pattern so far is put right." : "Your follow-ups are resting."}</h2>
        <p className="mk-hero__note">
          {empty
            ? "When the same kind of mistake shows up on two different questions within two weeks, it appears here. Three quick questions then tell us whether it is a habit, and if it is, you get a short fix."
            : "Each pattern comes back for a one-question follow-up a few days after you work on it. Spacing it out is what makes the fix stick."}
        </p>
      </div>
      {!empty && stats}
    </div>
  );
}

function PatternGroup({ title, note, rows, icon: GroupIcon }: { title: string; note: string; rows: PatternRow[]; icon: Icon }) {
  if (rows.length === 0) return null;
  const id = `pt-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section className="mk-subject pt-group" aria-labelledby={id}>
      <header className="pt-group__head">
        <span className="pt-group__icon" aria-hidden>
          <GroupIcon size={18} weight="duotone" />
        </span>
        <div>
          <h2 id={id}>{title}</h2>
          <p>{note}</p>
        </div>
        <span className="pt-group__count num">{rows.length}</span>
      </header>
      <ul className="pt-list">
        {rows.map((row) => (
          <li key={row.id}>
            <Link className="pt-row" href={patternHref(row.id) as Route}>
              <span className="pt-row__where">
                {row.subjectName}
                {row.subtopicNames.length > 0 && ` · ${row.subtopicNames.slice(0, 2).join(", ")}`}
              </span>
              <span className="pt-row__name">
                <MathText text={row.name} />
              </span>
              <span className="pt-row__wording">
                <MathText text={row.wording} />
              </span>
              <span className={`pt-tag is-${row.tone}`}>{row.tag}</span>
              <ArrowRight className="pt-row__go" size={18} weight="bold" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

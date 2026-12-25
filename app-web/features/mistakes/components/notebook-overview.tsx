import Link from "next/link";
import { ArrowRight, CheckCircle, Notebook } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import type { NotebookEntry, NotebookView } from "@/lib/server/mistakes/view";
import { REVIEW_SESSION_SIZE } from "@/lib/server/mistakes/view";
import { formatDay } from "./format";

/** About a minute each: answer, then read the explanation properly. */
const minutesFor = (count: number) => Math.max(2, Math.round(Math.min(count, REVIEW_SESSION_SIZE) * 1.1));

export function NotebookOverview({ view, tabs, places }: { view: NotebookView; tabs?: React.ReactNode; places: string }) {
  return (
    <section className="page mistakes">
      <header className="page-header">
        <div>
          <span className="eyebrow">Mistakes notebook</span>
          <h1>Put your mistakes right</h1>
          <p>
            Every question you get wrong, in any subject, waits here. It comes back the next day, then three days
            later. Get it right on two different days and it is cleared for good.
          </p>
        </div>
      </header>
      {tabs}

      <NotebookHero view={view} places={places} />

      {view.due.length > 0 && (
        <div className="mk-groups">
          {view.due.map((group) => (
            <section key={group.subjectId} className="mk-subject" style={{ ["--accent" as string]: group.accent }} aria-labelledby={`mk-${group.subjectId}`}>
              <header className="mk-subject__head">
                <h2 id={`mk-${group.subjectId}`}>{group.subjectName}</h2>
                <span>{group.entries.length} due</span>
              </header>
              <ol className="mk-list">
                {group.entries.map((entry) => (
                  <MistakeRow key={entry.questionId} entry={entry} today={view.today} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      {view.dueCount > 0 && view.laterCount > 0 && view.nextDue && (
        <p className="mk-later">
          {view.laterCount} more {view.laterCount === 1 ? "is" : "are"} resting. The next one comes back on {formatDay(view.nextDue)}.
        </p>
      )}
    </section>
  );
}

function NotebookHero({ view, places }: { view: NotebookView; places: string }) {
  const stats = (
    <dl className="mk-hero__stats">
      <div>
        <dt>In your notebook</dt>
        <dd className="num">{view.total}</dd>
      </div>
      <div>
        <dt>Cleared for good</dt>
        <dd className="num">{view.cleared}</dd>
      </div>
    </dl>
  );

  if (view.dueCount > 0) {
    const subjects = view.due.length;
    return (
      <div className="mk-hero">
        <div className="mk-hero__main">
          <span className="mk-hero__label">Due today</span>
          <p className="mk-hero__count">
            <b className="num">{view.dueCount}</b>
            <span>{view.dueCount === 1 ? "question to put right" : "questions to put right"}</span>
          </p>
          <p className="mk-hero__note">
            About {minutesFor(view.dueCount)} minutes{subjects > 1 ? ` · across ${subjects} subjects` : ""}
            {view.dueCount > REVIEW_SESSION_SIZE ? ` · ${REVIEW_SESSION_SIZE} at a time` : ""}
          </p>
          <Link className="btn btn--primary mk-hero__cta" href="/mistakes/review">
            Review due mistakes <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
        </div>
        {stats}
      </div>
    );
  }

  if (view.total > 0) {
    return (
      <div className="mk-hero is-calm">
        <div className="mk-hero__main">
          <span className="mk-hero__label">
            <CheckCircle size={16} weight="fill" aria-hidden /> All caught up
          </span>
          <h2>Nothing due today.</h2>
          <p className="mk-hero__note">
            Letting a mistake rest is part of learning it. {view.nextDue ? `The next one comes back on ${formatDay(view.nextDue)}.` : ""}
          </p>
        </div>
        {stats}
      </div>
    );
  }

  return (
    <div className="mk-hero is-calm">
      <div className="mk-hero__main">
        <span className="mk-hero__label">
          <Notebook size={16} weight="fill" aria-hidden /> {view.cleared > 0 ? "Notebook clear" : "A clean page"}
        </span>
        <h2>{view.cleared > 0 ? `You have put ${view.cleared} ${view.cleared === 1 ? "mistake" : "mistakes"} right.` : "No mistakes to put right yet."}</h2>
        <p className="mk-hero__note">
          {view.cleared > 0
            ? "Every one of them came back and you got it right twice. Keep practising; new ones will wait here."
            : `Mistakes are where the learning is. When you miss a question in ${places}, it waits here until you have it for good.`}
        </p>
        <Link className="btn btn--primary mk-hero__cta" href="/practice">
          Start practising <ArrowRight size={18} weight="bold" aria-hidden />
        </Link>
      </div>
      {view.cleared > 0 && stats}
    </div>
  );
}

function MistakeRow({ entry, today }: { entry: NotebookEntry; today: string }) {
  const overdue = entry.dueOn < today;
  return (
    <li className="mk-row">
      <span className="mk-row__where">
        {entry.topicName} · {entry.subtopicName}
      </span>
      <p className="mk-row__stem">
        <MathText text={entry.stem} />
      </p>
      <span className="mk-row__tags">
        <span className="mk-tag">{entry.misses === 0 ? "Right, but a guess" : entry.misses === 1 ? "Missed once" : `Missed ${entry.misses} times`}</span>
        {entry.halfway && <span className="mk-tag is-halfway">Right once · one more to clear</span>}
        {overdue && <span className="mk-tag is-overdue">Waiting since {formatDay(entry.dueOn, true)}</span>}
      </span>
    </li>
  );
}

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { SubjectIcon } from "@/features/utme/components/subject-icon";
import type { SsceSubjectView } from "@/lib/server/ssce/service";

/** One subject on the hub: objective estimate as a grade, theory average, last mock, and the way in. */
export function SubjectCard({ view }: { view: SsceSubjectView }) {
  const { estimate, theory } = view;
  return (
    <Link href={`/ssce/${view.slug}`} className="card ssce-subject subject" style={{ "--s": view.accent } as CSSProperties}>
      <div className="ssce-subject__head">
        <span className="target-row__icon">
          <SubjectIcon name={view.icon} />
        </span>
        <div>
          <h3>{view.name}</h3>
          <span className="ssce-subject__sub">{view.enrolled ? "One of your subjects" : `${view.objectiveCount} objective · ${view.theoryCount} theory`}</span>
        </div>
        <span className="ssce-grade" data-credit={estimate.enough ? view.credit || undefined : undefined} data-empty={!estimate.enough || undefined}>
          {estimate.enough ? view.grade.grade : "–"}
        </span>
      </div>

      <div className="ssce-meter" aria-label={estimate.enough ? `Objective estimate ${estimate.percent}%` : "No objective estimate yet"}>
        <div className="ssce-meter__track">
          {estimate.enough && <span className="ssce-meter__fill" style={{ width: `${estimate.percent}%` }} />}
          <span className="ssce-meter__credit" aria-hidden="true" />
        </div>
      </div>

      <dl className="ssce-subject__stats">
        <div>
          <dt>Objective</dt>
          <dd className="num">{estimate.enough ? `${estimate.percent}%` : `${estimate.answered} answered`}</dd>
        </div>
        <div>
          <dt>Theory</dt>
          <dd className="num">{theory.average === null ? "Not started" : `${theory.average}% · ${theory.attempted} done`}</dd>
        </div>
        <div>
          <dt>Last mock</dt>
          <dd className="num">{view.lastMock ? `${view.lastMock.correct}/${view.lastMock.total}` : "None yet"}</dd>
        </div>
      </dl>
      <span className="ssce-subject__go">
        Open {view.name} <ArrowRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}

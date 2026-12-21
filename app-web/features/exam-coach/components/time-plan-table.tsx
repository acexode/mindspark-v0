import type { CSSProperties } from "react";
import type { TimePlan } from "@/lib/domain/exam-analytics/types";
import type { CoachSubject } from "@/lib/server/exams/coach";

interface Props {
  plan: TimePlan;
  subjects: CoachSubject[];
}

/** Next time's minutes per subject beside last time's, with the pace each one works out to. */
export function TimePlanTable({ plan, subjects }: Props) {
  return (
    <div className="coach-plan">
      <table>
        <caption className="sr-only">Time plan for your next paper</caption>
        <thead>
          <tr>
            <th scope="col">Subject</th>
            <th scope="col" className="coach-plan__n">Questions</th>
            <th scope="col">Last time</th>
            <th scope="col">Next time</th>
            <th scope="col">Pace</th>
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((r) => {
            const over = r.usedMinutes - r.minutes;
            return (
              <tr key={r.subjectId} style={{ "--s": subjects.find((s) => s.subjectId === r.subjectId)?.accent } as CSSProperties}>
                <th scope="row">
                  <span className="utme-chip__dot" aria-hidden="true" />
                  {r.name}
                </th>
                <td className="coach-plan__n num">{r.questions}</td>
                <td className="num">
                  {r.usedMinutes} min
                  {Math.abs(over) >= 3 && <small data-over={over > 0 || undefined}>{over > 0 ? `${over} over` : `${-over} under`}</small>}
                </td>
                <td className="num">
                  <b>{r.minutes} min</b>
                </td>
                <td className="num">
                  {r.secondsPerQuestion} s<span className="coach-plan__long"> a question</span>
                </td>
              </tr>
            );
          })}
          <tr className="coach-plan__review">
            <th scope="row">Check flags and fill blanks</th>
            <td className="coach-plan__n" />
            <td />
            <td className="num">
              <b>{plan.reviewMinutes} min</b>
            </td>
            <td />
          </tr>
        </tbody>
      </table>
      <p className="coach-plan__reason">{plan.reason}</p>
    </div>
  );
}

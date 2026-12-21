import Link from "next/link";
import type { CSSProperties } from "react";
import type { CoursePriority } from "@/lib/domain/academic-planning/priorities";

/** Courses still to come, ranked by units × room to improve: where an hour of study moves the CGPA most. */
export function PriorityList({ priorities }: { priorities: CoursePriority[] }) {
  if (priorities.length === 0) return null;
  const top = Math.max(...priorities.map((p) => p.score), 0.0001);
  const linked = priorities.some((p) => p.courseId);
  return (
    <section className="acad-section" aria-labelledby="acad-priorities">
      <div className="acad-section__head">
        <div>
          <h2 id="acad-priorities">Where study time counts most</h2>
          <p>Credit units times room to improve. A weak 4-unit course moves your CGPA more than a strong 2-unit one.</p>
        </div>
        {linked && (
          <Link href="/planner" className="btn btn--secondary btn--sm">
            Open your planner
          </Link>
        )}
      </div>
      <ol className="acad-priorities card">
        {priorities.map((p, i) => (
          <li key={p.resultId} style={{ "--w": p.score / top } as CSSProperties}>
            <span className="acad-priorities__rank num" aria-hidden>{i + 1}</span>
            <div className="acad-priorities__body">
              <div className="acad-priorities__line">
                <strong>{p.label}</strong>
                <span className="acad-priorities__bar" aria-hidden><span /></span>
              </div>
              <p>{p.reason}</p>
            </div>
          </li>
        ))}
      </ol>
      {linked && <p className="acad-muted acad-note">Your study planner gives the courses at the top of this list more of the week.</p>}
    </section>
  );
}

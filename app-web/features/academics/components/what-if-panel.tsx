"use client";

import { classFor, pendingResults } from "@/lib/domain/academic-planning/gpa";
import type { AcademicSemester, GradingScale } from "@/lib/domain/academic-planning/types";

interface Props {
  scale: GradingScale;
  semesters: AcademicSemester[];
  current: number | null;
  projected: number | null;
  onExpected: (semesterId: string, resultId: string, expected: string | undefined) => void;
}

/** Pick a grade for each course whose result is not out; the CGPA moves as you pick. Picks are kept as expectations. */
export function WhatIfPanel({ scale, semesters, current, projected, onExpected }: Props) {
  const pending = pendingResults(semesters);
  const picked = pending.filter((p) => p.result.expected).length;
  const delta = projected !== null && current !== null ? Math.round((projected - current) * 100) / 100 : null;
  const cls = classFor(projected, scale);

  return (
    <section className="acad-panel card" aria-labelledby="acad-whatif">
      <h2 id="acad-whatif">What if…</h2>
      {pending.length === 0 ? (
        <p className="acad-muted">Courses marked &ldquo;Not out yet&rdquo; show here. Pick the grade you expect in each and watch your CGPA move before the results are published.</p>
      ) : (
        <>
          <div className="acad-whatif__result" aria-live="polite">
            <b className="num">{projected === null ? "–" : projected.toFixed(2)}</b>
            <div>
              <span>{picked === 0 ? "Pick a grade below" : `${cls ? cls.name : "Below the lowest class"}${delta !== null && delta !== 0 ? `, ${delta > 0 ? "up" : "down"} ${Math.abs(delta).toFixed(2)}` : ""}`}</span>
              <span className="acad-muted">
                {picked} of {pending.length} course{pending.length === 1 ? "" : "s"} picked
              </span>
            </div>
          </div>
          <ul className="acad-whatif__list">
            {pending.map(({ semester, result }) => (
              <li key={result.id}>
                <div className="acad-whatif__course">
                  <span className="acad-row__title">{result.code ? `${result.code} ${result.title}` : result.title}</span>
                  <span className="acad-muted">{result.units} units</span>
                </div>
                <div className="acad-chips" role="group" aria-label={`Expected grade for ${result.title}`}>
                  {scale.grades.map((g) => (
                    <button
                      key={g.grade}
                      type="button"
                      aria-pressed={result.expected === g.grade}
                      className="acad-chip"
                      onClick={() => onExpected(semester.id, result.id, result.expected === g.grade ? undefined : g.grade)}
                    >
                      {g.grade}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {picked > 0 && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => pending.forEach(({ semester, result }) => result.expected && onExpected(semester.id, result.id, undefined))}>
              Clear my picks
            </button>
          )}
        </>
      )}
    </section>
  );
}

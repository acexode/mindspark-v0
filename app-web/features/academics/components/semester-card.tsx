"use client";

import { useState } from "react";
import { Plus, Trash, X } from "@phosphor-icons/react";
import { semesterGpa, semesterLabel, totalsOf } from "@/lib/domain/academic-planning/gpa";
import type { AcademicSemester, CourseOption, CourseResult, GradingScale } from "@/lib/domain/academic-planning/types";
import { newId } from "./use-autosave";

interface Props {
  semester: AcademicSemester;
  scale: GradingScale;
  courses: CourseOption[];
  /** Other semesters, so a course already taken elsewhere is listed after the rest. */
  taken: AcademicSemester[];
  onChange: (change: (s: AcademicSemester) => AcademicSemester) => void;
  onResult: (resultId: string, change: Partial<CourseResult>) => void;
  onRemove: () => void;
}

const NOT_OUT = "";

export function SemesterCard({ semester, scale, courses, taken, onChange, onResult, onRemove }: Props) {
  const [confirming, setConfirming] = useState(false);
  const gpa = semesterGpa(semester, scale);
  const units = semester.results.reduce((n, r) => n + r.units, 0);
  const graded = totalsOf(semester.results, scale).units;
  const label = semesterLabel(semester);
  const here = new Set(semester.results.flatMap((r) => (r.courseId ? [r.courseId] : [])));
  const elsewhere = new Set(taken.flatMap((s) => s.results.flatMap((r) => (r.courseId ? [r.courseId] : []))));
  const fits = (c: CourseOption) => c.semester === semester.semester && (c.year === null || c.year === semester.year);
  const options = courses.filter((c) => !here.has(c.courseId)).sort((a, b) => Number(fits(b)) - Number(fits(a)) || Number(elsewhere.has(a.courseId)) - Number(elsewhere.has(b.courseId)));
  const suggested = options.filter(fits);
  const rest = options.filter((c) => !fits(c));

  const addCourse = (courseId: string) => {
    const c = courses.find((x) => x.courseId === courseId);
    if (!c) return;
    onChange((s) => ({ ...s, results: [...s.results, { id: newId(), courseId: c.courseId, code: c.code || undefined, title: c.title, units: c.units, grade: null }] }));
  };
  const addFree = () => onChange((s) => ({ ...s, results: [...s.results, { id: newId(), title: "New course", units: 3, grade: null }] }));
  const removeResult = (id: string) => onChange((s) => ({ ...s, results: s.results.filter((r) => r.id !== id) }));

  return (
    <article className="acad-semester card" aria-label={label}>
      <header className="acad-semester__head">
        <div className="acad-semester__when">
          <label className="sr-only" htmlFor={`${semester.id}-year`}>Year</label>
          <select id={`${semester.id}-year`} className="select select--quiet" value={semester.year} onChange={(e) => onChange((s) => ({ ...s, year: Number(e.target.value) }))}>
            {[1, 2, 3, 4, 5, 6, 7].map((y) => (
              <option key={y} value={y}>Year {y}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor={`${semester.id}-sem`}>Semester</label>
          <select id={`${semester.id}-sem`} className="select select--quiet" value={semester.semester} onChange={(e) => onChange((s) => ({ ...s, semester: e.target.value === "2" ? 2 : 1 }))}>
            <option value={1}>First semester</option>
            <option value={2}>Second semester</option>
          </select>
        </div>
        <div className="acad-semester__stats">
          <span>
            <b className="num">{gpa === null ? "–" : gpa.toFixed(2)}</b> GPA
          </span>
          <span>
            <b className="num">{units}</b> units{graded < units ? `, ${units - graded} pending` : ""}
          </span>
          {confirming ? (
            <span className="acad-confirm">
              <span>Remove this semester?</span>
              <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>Remove</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(false)}>Keep</button>
            </span>
          ) : (
            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove ${label}`} onClick={() => setConfirming(true)}>
              <Trash size={18} aria-hidden />
            </button>
          )}
        </div>
      </header>

      {semester.results.length > 0 && (
        <div className="acad-table" role="table" aria-label={`Courses in ${label}`}>
          <div className="acad-row acad-row--head" role="row">
            <span role="columnheader">Course</span>
            <span role="columnheader">Units</span>
            <span role="columnheader">Grade</span>
            <span role="columnheader"><span className="sr-only">Remove</span></span>
          </div>
          {semester.results.map((r) => (
            <div className="acad-row" role="row" key={r.id} data-pending={r.grade === null || undefined}>
              <span role="cell" className="acad-row__course">
                {r.courseId ? (
                  <>
                    {r.code && <span className="acad-code">{r.code}</span>}
                    <span className="acad-row__title">{r.title}</span>
                  </>
                ) : (
                  <span className="acad-row__free">
                    <input className="input input--sm acad-code-input" aria-label="Course code" placeholder="Code" maxLength={12} value={r.code ?? ""} onChange={(e) => onResult(r.id, { code: e.target.value || undefined })} />
                    <input className="input input--sm" aria-label="Course title" maxLength={120} value={r.title} onChange={(e) => onResult(r.id, { title: e.target.value })} onBlur={(e) => !e.target.value.trim() && onResult(r.id, { title: "Untitled course" })} />
                  </span>
                )}
              </span>
              <span role="cell" className="acad-row__units">
                <input
                  className="input input--sm acad-units"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={30}
                  aria-label={`Units for ${r.title}`}
                  value={r.units}
                  onChange={(e) => onResult(r.id, { units: Math.max(0, Math.min(30, Math.round(Number(e.target.value) || 0))) })}
                />
                <span className="acad-units-suffix" aria-hidden>units</span>
              </span>
              <span role="cell">
                <select className="select input--sm acad-grade" aria-label={`Grade for ${r.title}`} value={r.grade ?? NOT_OUT} onChange={(e) => onResult(r.id, { grade: e.target.value === NOT_OUT ? null : e.target.value })}>
                  <option value={NOT_OUT}>Not out yet</option>
                  {scale.grades.map((g) => (
                    <option key={g.grade} value={g.grade}>
                      {g.grade} ({g.point})
                    </option>
                  ))}
                  {r.grade && !scale.grades.some((g) => g.grade === r.grade) && <option value={r.grade}>{r.grade} (not on this scale)</option>}
                </select>
              </span>
              <span role="cell">
                <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove ${r.title}`} onClick={() => removeResult(r.id)}>
                  <X size={16} aria-hidden />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      <footer className="acad-semester__add">
        {options.length > 0 && (
          <>
            <label className="sr-only" htmlFor={`${semester.id}-add`}>Add a course from your programme</label>
            <select id={`${semester.id}-add`} className="select input--sm" value="" onChange={(e) => addCourse(e.target.value)}>
              <option value="">Add a course from your programme…</option>
              {suggested.length > 0 && (
                <optgroup label="This semester">
                  {suggested.map((c) => <CourseItem key={c.courseId} c={c} />)}
                </optgroup>
              )}
              {rest.length > 0 && (
                <optgroup label={suggested.length > 0 ? "Other courses" : "Your programme"}>
                  {rest.map((c) => <CourseItem key={c.courseId} c={c} />)}
                </optgroup>
              )}
            </select>
          </>
        )}
        <button type="button" className="btn btn--ghost btn--sm" onClick={addFree}>
          <Plus size={16} aria-hidden /> {options.length > 0 ? "Another course" : "Add a course"}
        </button>
      </footer>
    </article>
  );
}

function CourseItem({ c }: { c: CourseOption }) {
  return (
    <option value={c.courseId}>
      {c.code ? `${c.code} ` : ""}
      {c.title} · {c.units} unit{c.units === 1 ? "" : "s"}
    </option>
  );
}

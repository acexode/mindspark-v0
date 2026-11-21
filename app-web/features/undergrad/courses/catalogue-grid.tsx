"use client";

import Link from "next/link";
import type { Route } from "next";
import { useMemo, useState } from "react";
import { CheckCircle, MagnifyingGlass } from "@phosphor-icons/react";
import { addSubject } from "@/features/learning/server/actions";

export interface CatalogueRow {
  id: string;
  code: string | null;
  name: string;
  units: number | null;
  topics: number;
  accent: string;
  href: string;
  enrolled: boolean;
  percent: number;
  semester: 1 | 2 | null;
  /** "Year 2", or null when the course has no year. */
  yearLabel: string | null;
  /** Negative = an earlier year than the student's own, positive = ahead of it. */
  yearOffset: number;
}

type SemesterFilter = "all" | 1 | 2;
type StatusFilter = "all" | "enrolled" | "available" | "other-year";

const STATUS_CHIPS: { value: StatusFilter; label: string }[] = [
  { value: "enrolled", label: "Enrolled" },
  { value: "available", label: "Not enrolled" },
  { value: "other-year", label: "Other years" },
];

function matches(row: CatalogueRow, query: string, semester: SemesterFilter, status: StatusFilter): boolean {
  if (semester !== "all" && row.semester !== semester) return false;
  if (status === "enrolled" && !row.enrolled) return false;
  if (status === "available" && row.enrolled) return false;
  if (status === "other-year" && row.yearOffset === 0) return false;
  if (!query) return true;
  return `${row.name} ${row.code ?? ""}`.toLowerCase().includes(query);
}

/** The whole programme, searchable and filterable. Filtering is instant because the list is small and already on the page. */
export function CatalogueGrid({ rows }: { rows: CatalogueRow[] }) {
  const [query, setQuery] = useState("");
  const [semester, setSemester] = useState<SemesterFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");

  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => rows.filter((row) => matches(row, needle, semester, status)), [rows, needle, semester, status]);
  const units = visible.reduce((sum, row) => sum + (row.units ?? 0), 0);
  const hasSemesters = rows.some((row) => row.semester !== null);

  return (
    <>
      <div className="catalogue-filters">
        <div className="input-group catalogue-filters__search">
          <MagnifyingGlass size={18} className="icon" aria-hidden />
          <label className="visually-hidden" htmlFor="catalogue-search">
            Search courses
          </label>
          <input
            id="catalogue-search"
            type="search"
            className="input"
            placeholder="Search courses by name or code"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {hasSemesters && (
          <div className="segmented" role="group" aria-label="Semester">
            {(["all", 1, 2] as const).map((value) => (
              <button key={value} type="button" className="segmented__btn" aria-pressed={semester === value} onClick={() => setSemester(value)}>
                {value === "all" ? "All" : `Semester ${value}`}
              </button>
            ))}
          </div>
        )}
        <div className="catalogue-filters__chips" role="group" aria-label="Show">
          {STATUS_CHIPS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={status === value ? "chip is-selected" : "chip"}
              aria-pressed={status === value}
              onClick={() => setStatus(status === value ? "all" : value)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-sm text-muted text-num catalogue-filters__count" role="status">
          {visible.length} course{visible.length === 1 ? "" : "s"} · {units} unit{units === 1 ? "" : "s"}
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="empty-note">No courses match those filters.</p>
      ) : (
        <div className="catalogue-grid">
          {visible.map((course) => (
            <article key={course.id} className="card subject catalogue-card" style={{ ["--s" as string]: course.accent }}>
              <div className="catalogue-card__header">
                <span className="subject-glyph" aria-hidden>
                  {(course.code ?? course.name).slice(0, 3).toUpperCase()}
                </span>
                {course.code && <span className="course-code">{course.code}</span>}
                {course.enrolled && (
                  <span className="badge badge--success">
                    <CheckCircle size={14} weight="fill" aria-hidden /> Enrolled
                  </span>
                )}
              </div>
              <div className="catalogue-card__body">
                <h3 className="heading-4">
                  <Link href={course.href as Route} className="catalogue-card__link">
                    {course.name}
                  </Link>
                </h3>
                <div className="text-xs text-muted">
                  {[course.units ? `${course.units} unit${course.units === 1 ? "" : "s"}` : null, `${course.topics} module${course.topics === 1 ? "" : "s"}`, course.semester ? `Semester ${course.semester}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                {course.enrolled ? (
                  <div className="progress-bar progress-bar--thin" role="img" aria-label={`${course.percent}% complete`}>
                    <i className="progress-bar__fill" style={{ ["--p" as string]: course.percent }} />
                  </div>
                ) : (
                  <div className="catalogue-card__enrol">
                    <span className="text-xs text-muted">
                      {course.yearLabel ?? "No year set"}
                      {course.yearOffset > 0 ? " · ahead of your year" : course.yearOffset < 0 ? " · earlier year" : ""}
                    </span>
                    <form action={addSubject.bind(null, course.id)}>
                      <button type="submit" className="btn btn--secondary btn--sm">
                        Enrol
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

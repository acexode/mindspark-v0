"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { Rows, SquaresFour } from "@phosphor-icons/react";

export interface CourseRow {
  id: string;
  code: string | null;
  name: string;
  units: number | null;
  accent: string;
  href: string;
  percent: number;
  /** ISO time of the last lesson opened, or null. */
  lastAt: string | null;
  lastLabel: string;
}

type SortKey = "recent" | "name" | "progress";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "recent", label: "Sort: last studied" },
  { value: "progress", label: "Sort: least complete" },
  { value: "name", label: "Sort: name" },
];

function sorted(rows: CourseRow[], key: SortKey): CourseRow[] {
  const copy = [...rows];
  if (key === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  if (key === "progress") return copy.sort((a, b) => a.percent - b.percent);
  return copy.sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));
}

/** The semester's courses as cards or a table, whichever the student prefers (remembered on this device). */
export function CourseList({
  rows,
  title,
  summary,
}: {
  rows: CourseRow[];
  title: string;
  summary: string;
}) {
  const [sort, setSort] = useState<SortKey>("recent");
  const [view, setView] = useState<"cards" | "table">("cards");

  // Read after mount: the server cannot know the stored choice, and guessing on first render would break hydration.
  useEffect(() => {
    try {
      if (localStorage.getItem("ms.courses.view") === "table") setView("table");
    } catch {
      // Storage blocked: stay on cards.
    }
  }, []);

  function chooseView(next: "cards" | "table") {
    setView(next);
    try {
      localStorage.setItem("ms.courses.view", next);
    } catch {
      // Not remembered; still works.
    }
  }

  const list = sorted(rows, sort);

  return (
    <>
      <div className="dashboard-courses__head">
        <h2 id="semester-title" className="heading-3">
          {title}
        </h2>
        <span className="text-sm text-muted text-num">{summary}</span>
        <div className="course-list__tools">
          <div className="select-group">
            <select
              className="select course-list__sort"
              aria-label="Sort courses"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="segmented" role="group" aria-label="View">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={view === "cards"}
              aria-label="Cards"
              onClick={() => chooseView("cards")}
            >
              <SquaresFour size={18} aria-hidden />
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={view === "table"}
              aria-label="Table"
              onClick={() => chooseView("table")}
            >
              <Rows size={18} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {view === "cards" ? (
        <div className="course-tiles">
          {list.map((course) => (
            <Link
              key={course.id}
              href={course.href as Route}
              className="card card--interactive subject course-tile"
              style={{ ["--s" as string]: course.accent }}
            >
              <div className="course-tile__top">
                {course.code && (
                  <span className="course-code">{course.code}</span>
                )}
                {course.units !== null && (
                  <span className="text-xs text-muted">
                    {course.units} unit{course.units === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <h3 className="heading-4">{course.name}</h3>
              <div
                className="progress-bar progress-bar--thin"
                role="img"
                aria-label={`${course.percent}% complete`}
              >
                <i
                  className="progress-bar__fill"
                  style={{ ["--p" as string]: course.percent }}
                />
              </div>
              <div className="course-tile__meta">
                <span className="text-num">{course.percent}% complete</span>
                <span>{course.lastLabel}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <table className="course-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Units</th>
              <th>Completion</th>
              <th>Last studied</th>
            </tr>
          </thead>
          <tbody>
            {list.map((course) => (
              <tr
                key={course.id}
                style={{ ["--row-accent" as string]: course.accent }}
              >
                <td className="course-title">
                  <Link href={course.href as Route}>
                    {course.code ? `${course.code} · ` : ""}
                    {course.name}
                  </Link>
                </td>
                <td className="tabular-nums">{course.units ?? "—"}</td>
                <td className="tabular-nums">{course.percent}%</td>
                <td>{course.lastLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

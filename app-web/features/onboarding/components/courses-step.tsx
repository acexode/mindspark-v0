"use client";

import { useId, useMemo, useState } from "react";
import { Check, MagnifyingGlass } from "@phosphor-icons/react";
import { classLevelName } from "@/lib/domain/classes/labels";
import { subjectGlyph } from "@/lib/domain/student/subject-glyph";
import type { SelectableSubject } from "@/features/onboarding/lib/selectable-subjects";

interface CoursesStepProps {
  available: SelectableSubject[];
  selected: string[];
  onChange: (next: string[]) => void;
  undergraduate: boolean;
  classLevel: string;
}

interface Group {
  key: string;
  title: string;
  items: SelectableSubject[];
}

function groupCourses(available: SelectableSubject[], undergraduate: boolean): Group[] {
  if (!undergraduate) return [{ key: "all", title: "Subjects", items: available }];
  const bySemester = new Map<string, SelectableSubject[]>();
  for (const course of available) {
    const key = course.semester ? `Semester ${course.semester}` : "Other courses";
    bySemester.set(key, [...(bySemester.get(key) ?? []), course]);
  }
  return [...bySemester.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([title, items]) => ({ key: title, title, items }));
}

/** A searchable, grouped picker. Courses are toggle buttons, so Space and Enter work and a screen reader hears the state. */
export function CoursesStep({ available, selected, onChange, undergraduate, classLevel }: CoursesStepProps) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const visible = useMemo(
    () =>
      needle
        ? available.filter((course) => [course.name, course.courseCode ?? ""].some((text) => text.toLowerCase().includes(needle)))
        : available,
    [available, needle],
  );
  const groups = useMemo(() => groupCourses(visible, undergraduate), [visible, undergraduate]);
  const noun = undergraduate ? "course" : "subject";

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  function toggleGroup(group: Group) {
    const ids = group.items.map((item) => item.id);
    const allOn = ids.every((id) => selected.includes(id));
    onChange(allOn ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])]);
  }

  return (
    <div className="courses-step">
      {available.length > 1 && (
        <div className="input-group">
          <MagnifyingGlass size={18} className="icon" aria-hidden />
          <label className="visually-hidden" htmlFor={searchId}>
            Search {noun}s
          </label>
          <input
            id={searchId}
            type="search"
            className="input"
            placeholder={`Search ${noun}s by name or code`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      )}

      {available.length === 0 && (
        <p className="field__hint">
          {undergraduate ? "No courses are published for this programme yet." : `No subjects are published for ${classLevelName(classLevel)} yet.`}
        </p>
      )}
      {available.length > 0 && visible.length === 0 && <p className="field__hint">Nothing matches “{query}”.</p>}

      {groups.map((group) => {
        const allOn = group.items.length > 0 && group.items.every((item) => selected.includes(item.id));
        return (
          <section key={group.key} className="course-group" aria-label={group.title}>
            <header className="course-group__head">
              <h3>
                {group.title} <span>({group.items.length})</span>
              </h3>
              {group.items.length > 1 && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => toggleGroup(group)}>
                  {allOn ? "Clear all in group" : "Select all"}
                </button>
              )}
            </header>
            <div className="course-grid">
              {group.items.map((course) => {
                const on = selected.includes(course.id);
                return (
                  <button
                    key={course.id}
                    type="button"
                    aria-pressed={on}
                    className={on ? "course-option is-on subject" : "course-option subject"}
                    style={{ ["--s" as string]: course.accentColor }}
                    onClick={() => toggle(course.id)}
                  >
                    <span className="subject-glyph" aria-hidden>
                      {subjectGlyph(course.courseCode ?? course.name)}
                    </span>
                    <span className="course-option__text">
                      <strong>{course.name}</strong>
                      {(course.courseCode || course.creditUnits) && (
                        <small>
                          {[course.courseCode, course.creditUnits ? `${course.creditUnits} unit${course.creditUnits === 1 ? "" : "s"}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      )}
                    </span>
                    <span className="course-option__tick" aria-hidden>
                      {on && <Check size={14} weight="bold" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

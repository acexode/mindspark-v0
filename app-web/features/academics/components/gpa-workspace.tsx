"use client";

import { useCallback, useMemo, useState } from "react";
import { Plus } from "@phosphor-icons/react";
import { saveAcademics } from "@/features/academics/server/actions";
import { cgpa, cumulativeTotals, pendingResults, sortSemesters } from "@/lib/domain/academic-planning/gpa";
import { rankPriorities } from "@/lib/domain/academic-planning/priorities";
import { defaultPlan } from "@/lib/domain/academic-planning/target";
import type { AcademicSemester, AcademicsState, CourseOption, CourseResult, GradingScale } from "@/lib/domain/academic-planning/types";
import { GpaHero } from "./gpa-hero";
import { PriorityList } from "./priority-list";
import { ScalePanel } from "./scale-panel";
import { SemesterCard } from "./semester-card";
import { TargetPanel } from "./target-panel";
import { newId, SaveIndicator, useAutosave } from "./use-autosave";
import { WhatIfPanel } from "./what-if-panel";

export interface GpaWorkspaceProps {
  initial: AcademicsState;
  scales: GradingScale[];
  courses: CourseOption[];
  programmeName: string | null;
  durationYears: number | null;
  /** Mastery in Mindspark courses the student has practised, for ranking priorities. */
  mastery: Record<string, number>;
}

function nextSemester(semesters: readonly AcademicSemester[]): Pick<AcademicSemester, "year" | "semester"> {
  const last = sortSemesters(semesters).at(-1);
  if (!last) return { year: 1, semester: 1 };
  return last.semester === 1 ? { year: last.year, semester: 2 } : { year: Math.min(7, last.year + 1), semester: 1 };
}

export function GpaWorkspace({ initial, scales, courses, programmeName, durationYears, mastery }: GpaWorkspaceProps) {
  const [state, setState] = useState<AcademicsState>(initial);
  const status = useAutosave(state, saveAcademics);
  const update = useCallback((change: (s: AcademicsState) => AcademicsState) => setState((s) => change(s)), []);

  const scale = (state.scaleId === "custom" ? state.customScale : scales.find((s) => s.id === state.scaleId)) ?? scales[0];
  const semesters = useMemo(() => sortSemesters(state.semesters), [state.semesters]);
  const plan = state.plan ?? defaultPlan(semesters, durationYears);
  const current = cgpa(semesters, scale);
  const projected = cgpa(semesters, scale, true);
  const totals = cumulativeTotals(semesters, scale);
  const pending = pendingResults(semesters);
  const priorities = useMemo(() => rankPriorities(semesters, scale, mastery), [semesters, scale, mastery]);

  const setSemester = (id: string, change: (s: AcademicSemester) => AcademicSemester) =>
    update((s) => ({ ...s, semesters: s.semesters.map((x) => (x.id === id ? change(x) : x)) }));
  const setResult = (semesterId: string, resultId: string, change: Partial<CourseResult>) =>
    setSemester(semesterId, (s) => ({ ...s, results: s.results.map((r) => (r.id === resultId ? { ...r, ...change } : r)) }));
  const addSemester = () => update((s) => ({ ...s, semesters: [...s.semesters, { id: newId(), ...nextSemester(s.semesters), results: [] }] }));

  return (
    <div className="acad-stack">
      <GpaHero scale={scale} current={current} projected={pending.some((p) => p.result.expected) ? projected : null} units={totals.units} semesters={semesters} target={state.targetCgpa ?? null} />

      <section className="acad-section" aria-labelledby="acad-semesters">
        <div className="acad-section__head">
          <div>
            <h2 id="acad-semesters">Your semesters</h2>
            <p>{programmeName ? `Pick courses from ${programmeName} and their units fill in, or add any other course.` : "Add each course with its credit units and grade."}</p>
          </div>
          <SaveIndicator status={status} />
        </div>
        {semesters.length === 0 ? (
          <div className="acad-empty card">
            <h3>Start with your first semester</h3>
            <p>Add the courses you took, their units and your grades. Results that are not out yet can wait; leave them as &ldquo;Not out yet&rdquo;.</p>
            <button type="button" className="btn btn--primary" onClick={addSemester}>
              <Plus size={18} aria-hidden /> Add Year 1, first semester
            </button>
          </div>
        ) : (
          <>
            {semesters.map((semester) => (
              <SemesterCard
                key={semester.id}
                semester={semester}
                scale={scale}
                courses={courses}
                taken={semesters.filter((s) => s.id !== semester.id)}
                onChange={(change) => setSemester(semester.id, change)}
                onResult={(resultId, change) => setResult(semester.id, resultId, change)}
                onRemove={() => update((s) => ({ ...s, semesters: s.semesters.filter((x) => x.id !== semester.id) }))}
              />
            ))}
            <button type="button" className="btn btn--secondary acad-add-semester" onClick={addSemester}>
              <Plus size={18} aria-hidden /> Add a semester
            </button>
          </>
        )}
      </section>

      <div className="acad-grid">
        <TargetPanel
          scale={scale}
          semesters={semesters}
          plan={plan}
          target={state.targetCgpa ?? null}
          onTarget={(targetCgpa) => update((s) => ({ ...s, targetCgpa: targetCgpa ?? undefined }))}
          onPlan={(next) => update((s) => ({ ...s, plan: next }))}
        />
        <WhatIfPanel scale={scale} semesters={semesters} current={current} projected={projected} onExpected={(semesterId, resultId, expected) => setResult(semesterId, resultId, { expected })} />
      </div>

      <PriorityList priorities={priorities} />

      <ScalePanel
        scales={scales}
        scaleId={state.scaleId}
        custom={state.customScale ?? null}
        onScale={(scaleId) => update((s) => ({ ...s, scaleId }))}
        onCustom={(customScale) => update((s) => ({ ...s, scaleId: "custom", customScale }))}
      />
    </div>
  );
}

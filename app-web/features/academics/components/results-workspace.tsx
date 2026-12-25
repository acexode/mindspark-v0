"use client";

import { useCallback, useMemo, useState } from "react";
import { Plus } from "@phosphor-icons/react";
import { saveTermResults } from "@/features/academics/server/actions";
import { sameTerm, withSchoolTerms } from "@/lib/domain/school-cards/kept";
import { sortTerms, subjectLines, termAverage, termTrend } from "@/lib/domain/academic-planning/terms";
import { classLadder, curriculumOfClass } from "@/lib/domain/student/curriculum";
import type { SchoolTerm, TermResultsState, TermScore } from "@/lib/domain/academic-planning/types";
import type { SsceTargetsView, StudentSubjectOption } from "@/lib/server/academics/results";
import { SsceTargets } from "./ssce-targets";
import { SubjectTable } from "./subject-table";
import { TermCard } from "./term-card";
import { TrendChart } from "./trend-chart";
import { newId, SaveIndicator, useAutosave } from "./use-autosave";

interface Props {
  initial: TermResultsState;
  /** Terms the school has published, read only: they count in the average and the trend, and are never sent back. */
  published: SchoolTerm[];
  subjects: StudentSubjectOption[];
  classLevel: string;
  ssce: SsceTargetsView | null;
  children?: React.ReactNode;
}

function nextTerm(terms: readonly SchoolTerm[], classLevel: string): Pick<SchoolTerm, "classLevel" | "term"> {
  const last = sortTerms(terms).at(-1);
  // Nothing yet, or a student who has changed curriculum since: start at the class they are in now.
  if (!last || curriculumOfClass(last.classLevel) !== curriculumOfClass(classLevel)) return { classLevel, term: 1 };
  const ladder = classLadder(classLevel);
  if (last.term < 3) return { classLevel: last.classLevel, term: (last.term + 1) as 2 | 3 };
  const i = ladder.indexOf(last.classLevel);
  return { classLevel: ladder[Math.min(ladder.length - 1, i + 1)], term: 1 };
}

function changeWords(change: number | null): string {
  if (change === null) return "Add the next term's scores to see which way you are heading.";
  if (Math.abs(change) < 1) return "About the same as the term before.";
  return `${change > 0 ? "Up" : "Down"} ${Math.abs(change)} points on the term before.`;
}

/** Term scores per subject, the average and trend, and WAEC/NECO targets. `children` is the UTME link, rendered on the server. */
export function ResultsWorkspace({ initial, published, subjects, classLevel, ssce, children }: Props) {
  const [state, setState] = useState<TermResultsState>(initial);
  const status = useAutosave(state, saveTermResults);
  const update = useCallback((change: (s: TermResultsState) => TermResultsState) => setState(change), []);

  const terms = useMemo(() => sortTerms(state.terms), [state.terms]);
  const all = useMemo(() => withSchoolTerms(state.terms, published), [state.terms, published]);
  const trend = useMemo(() => termTrend(all), [all]);
  const lines = useMemo(() => subjectLines(all), [all]);
  const latest = trend.filter((p) => p.average !== null).at(-1) ?? null;

  const setTerm = (id: string, change: (t: SchoolTerm) => SchoolTerm) => update((s) => ({ ...s, terms: s.terms.map((t) => (t.id === id ? change(t) : t)) }));
  const addTerm = () =>
    update((s) => {
      const known = withSchoolTerms(s.terms, published);
      const previous = sortTerms(known).at(-1);
      // A new term starts with the subjects of the last one (or the student's own), scores blank.
      const rows: TermScore[] = previous
        ? previous.results.map((r) => ({ subjectId: r.subjectId, name: r.name, score: null }))
        : subjects.map((x) => ({ subjectId: x.subjectId, name: x.name, score: null }));
      return { ...s, terms: [...s.terms, { id: newId(), ...nextTerm(known, classLevel), results: rows }] };
    });

  return (
    <div className="acad-stack">
      <div className="acad-hero acad-hero--terms">
        <div className="acad-hero__top">
          <div>
            <span className="acad-hero__label">School term average</span>
            {latest ? (
              <>
                <div className="acad-hero__score">
                  <b className="num">{latest.average}%</b>
                  <span>{latest.label}</span>
                </div>
                <p className="acad-hero__reason">{changeWords(latest.change)}</p>
              </>
            ) : (
              <div className="acad-hero__empty">
                <h2>Your term average appears here</h2>
                <p>Type in your scores from your school report card, out of 100. Add a term each time a report comes home and watch the trend.</p>
              </div>
            )}
          </div>
          {lines.length > 0 && (
            <div className="acad-hero__side">
              <b className="num">{lines.length}</b>
              <span>subject{lines.length === 1 ? "" : "s"} tracked</span>
            </div>
          )}
        </div>
        {trend.filter((p) => p.average !== null).length >= 2 && <TrendChart points={trend} />}
      </div>

      <section className="acad-section" aria-labelledby="acad-terms">
        <div className="acad-section__head">
          <div>
            <h2 id="acad-terms">{published.length > 0 ? "Terms you typed in" : "Your terms"}</h2>
            <p>Scores out of 100, as they are on your report card.</p>
          </div>
          <SaveIndicator status={status} />
        </div>
        {terms.length === 0 ? (
          <div className="acad-empty card">
            <h3>{published.length > 0 ? "Add a term from before" : "Start with your last report card"}</h3>
            <p>We&rsquo;ll list your subjects; you type each score. Leave a box empty if a subject wasn&rsquo;t on that report.</p>
            <button type="button" className="btn btn--primary" onClick={addTerm}>
              <Plus size={18} aria-hidden /> Add a term
            </button>
          </div>
        ) : (
          <>
            <div className="acad-terms">
              {[...terms].reverse().map((t) => (
                <TermCard
                  key={t.id}
                  term={t}
                  subjects={subjects}
                  average={termAverage(t.results)}
                  published={published.some((p) => sameTerm(p, t))}
                  onChange={(change) => setTerm(t.id, change)}
                  onRemove={() => update((s) => ({ ...s, terms: s.terms.filter((x) => x.id !== t.id) }))}
                />
              ))}
            </div>
            <button type="button" className="btn btn--secondary acad-add-semester" onClick={addTerm}>
              <Plus size={18} aria-hidden /> Add the next term
            </button>
          </>
        )}
      </section>

      {lines.length > 0 && <SubjectTable lines={lines} />}

      {ssce && (
        <SsceTargets
          view={ssce}
          targets={state.ssceTargets ?? {}}
          termScores={Object.fromEntries(lines.flatMap((l) => (l.subjectId ? [[l.subjectId, l.latest]] : [])))}
          onTarget={(subjectId, grade) => update((s) => ({ ...s, ssceTargets: { ...(s.ssceTargets ?? {}), [subjectId]: grade } }))}
        />
      )}
      {children}
    </div>
  );
}

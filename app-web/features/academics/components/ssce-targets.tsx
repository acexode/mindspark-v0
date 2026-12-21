"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ssceTarget, type SsceTargetStatus } from "@/lib/domain/academic-planning/ssce-target";
import type { SsceTargetsView } from "@/lib/server/academics/results";

interface Props {
  view: SsceTargetsView;
  targets: Record<string, string>;
  /** Latest school term score per subject id, for context. */
  termScores: Record<string, number>;
  onTarget: (subjectId: string, grade: string) => void;
}

const BADGE: Record<SsceTargetStatus, { text: string; tone: string }> = {
  "on-track": { text: "On track", tone: "success" },
  reachable: { text: "Within reach", tone: "brand" },
  stretch: { text: "A stretch", tone: "warning" },
  "lift-objective": { text: "Objective first", tone: "warning" },
  "no-evidence": { text: "Needs practice", tone: "info" },
};

/** "To get B3 or better in Physics you need about…", per subject, from the WAEC/NECO estimate and grade bands. */
export function SsceTargets({ view, targets, termScores, onTarget }: Props) {
  const grades = view.bands.filter((b) => b.min > 0);
  return (
    <section className="acad-section" aria-labelledby="acad-ssce">
      <div className="acad-section__head">
        <div>
          <h2 id="acad-ssce">WAEC and NECO grade targets</h2>
          <p>Pick the grade you want in each subject. The target moves as your practice on the WAEC/NECO page grows.</p>
        </div>
        <Link href="/ssce" className="btn btn--secondary btn--sm">
          WAEC/NECO practice
        </Link>
      </div>
      <ul className="acad-targets">
        {view.subjects.map((s) => {
          const grade = targets[s.subjectId] ?? view.creditGrade;
          const t = ssceTarget({
            subjectName: s.name,
            bands: view.bands,
            targetGrade: grade,
            objectiveShare: s.objectiveShare,
            objective: s.objective,
            answersToEstimate: s.answersToEstimate,
            theoryAverage: s.theoryAverage,
            termScore: termScores[s.subjectId] ?? null,
          });
          const badge = BADGE[t.status];
          return (
            <li key={s.subjectId} className="acad-target card" style={{ "--s": s.accent } as CSSProperties}>
              <div className="acad-target__head">
                <span className="utme-chip__dot" aria-hidden />
                <h3>{s.name}</h3>
                <span className={`badge badge--${badge.tone}`}>{badge.text}</span>
                <label className="acad-target__pick">
                  <span className="acad-muted">Aim for</span>
                  <select className="select input--sm" value={grade} onChange={(e) => onTarget(s.subjectId, e.target.value)} aria-label={`Target grade in ${s.name}`}>
                    {grades.map((b) => (
                      <option key={b.grade} value={b.grade}>
                        {b.grade} ({b.min}%+)
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="acad-target__sentence">{t.sentence}</p>
              <TargetBars objective={s.objective?.percent ?? null} theoryNeeded={t.theoryNeeded} theoryNow={s.theoryAverage} overall={t.overall} floor={t.objectiveFloor} />
              <p className="acad-muted acad-target__reason">{t.reason}</p>
              {(t.status === "no-evidence" || t.status === "lift-objective" || t.status === "stretch") && (
                <Link className="acad-target__link" href={`/ssce/${s.slug}`}>
                  Practise {s.name} objective questions
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="acad-muted acad-note">Grades come from all papers together. We count the objective paper as roughly a third of the marks until the mark split is checked against WAEC&rsquo;s syllabus.</p>
    </section>
  );
}

/** Two short bars: objective now (or the floor to reach) and theory needed (against theory so far). */
function TargetBars(props: { objective: number | null; theoryNeeded: number | null; theoryNow: number | null; overall: number; floor: number | null }) {
  const { objective, theoryNeeded, theoryNow, overall, floor } = props;
  const rows = [
    { key: "Objective", now: objective, need: floor ?? (objective === null ? overall : null), label: objective === null ? "no estimate yet" : `${objective}% now` },
    { key: "Theory", now: theoryNow, need: theoryNeeded ?? (objective === null ? overall : null), label: theoryNeeded !== null ? `about ${theoryNeeded}% needed` : floor !== null ? "full marks would not be enough" : `about ${overall}% needed` },
  ];
  return (
    <div className="acad-bars" aria-hidden="true">
      {rows.map((r) => (
        <div key={r.key} className="acad-bars__row">
          <span className="acad-bars__key">{r.key}</span>
          <span className="acad-bars__track">
            {r.now !== null && <span className="acad-bars__now" style={{ width: `${r.now}%` }} />}
            {r.need !== null && <span className="acad-bars__need" style={{ left: `${Math.min(100, r.need)}%` }} />}
          </span>
          <span className="acad-bars__label">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

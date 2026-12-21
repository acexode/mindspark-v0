"use client";

import { useEffect, useState } from "react";
import { solveTarget, type TargetStatus } from "@/lib/domain/academic-planning/target";
import type { AcademicSemester, GradingScale, ProgrammePlan } from "@/lib/domain/academic-planning/types";

interface Props {
  scale: GradingScale;
  semesters: AcademicSemester[];
  plan: ProgrammePlan;
  target: number | null;
  onTarget: (target: number | null) => void;
  onPlan: (plan: ProgrammePlan) => void;
}

const BADGE: Record<TargetStatus, { text: string; tone: string }> = {
  reachable: { text: "Reachable", tone: "brand" },
  secured: { text: "Already secured", tone: "success" },
  "out-of-reach": { text: "Out of reach", tone: "warning" },
  "finished-met": { text: "Met", tone: "success" },
  "finished-missed": { text: "Finished", tone: "warning" },
};

/** "To graduate with 4.50 you need…": the target, the programme's length, and the exact answer. */
export function TargetPanel({ scale, semesters, plan, target, onTarget, onPlan }: Props) {
  const [draft, setDraft] = useState(target === null ? "" : target.toFixed(2));
  useEffect(() => setDraft(target === null ? "" : target.toFixed(2)), [target]);
  const result = target === null ? null : solveTarget({ semesters, scale, plan, target });

  const commit = (text: string) => {
    const value = Number(text);
    if (text.trim() === "") onTarget(null);
    else if (Number.isFinite(value) && value > 0 && value <= scale.maxPoint) onTarget(Math.round(value * 100) / 100);
    else setDraft(target === null ? "" : target.toFixed(2));
  };
  const setPlan = (key: keyof ProgrammePlan, text: string, max: number) => {
    const v = Math.round(Number(text));
    if (Number.isFinite(v) && v >= 1 && v <= max) onPlan({ ...plan, [key]: v });
  };

  return (
    <section className="acad-panel card" aria-labelledby="acad-target">
      <h2 id="acad-target">Graduate with…</h2>
      <div className="acad-target__classes" role="group" aria-label="Pick a class as your target">
        {scale.classes.slice(0, 3).map((c) => (
          <button key={c.name} type="button" className="acad-pill" aria-pressed={target === c.min} onClick={() => onTarget(c.min)}>
            {c.name} <span className="num">{c.min.toFixed(2)}</span>
          </button>
        ))}
      </div>
      <div className="acad-target__inputs">
        <label className="field">
          <span className="field__label">Target CGPA</span>
          <input className="input" inputMode="decimal" value={draft} placeholder={`e.g. ${(scale.classes[1]?.min ?? scale.maxPoint * 0.7).toFixed(2)}`} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)} />
        </label>
        <label className="field">
          <span className="field__label">Semesters in your programme</span>
          <input className="input" type="number" min={1} max={20} value={plan.totalSemesters} onChange={(e) => setPlan("totalSemesters", e.target.value, 20)} />
        </label>
        <label className="field">
          <span className="field__label">Usual units a semester</span>
          <input className="input" type="number" min={1} max={60} value={plan.unitsPerSemester} onChange={(e) => setPlan("unitsPerSemester", e.target.value, 60)} />
        </label>
      </div>

      {result ? (
        <div className="acad-answer" data-status={result.status} aria-live="polite">
          <span className={`badge badge--${BADGE[result.status].tone}`}>{BADGE[result.status].text}</span>
          <p className="acad-answer__sentence">{result.sentence}</p>
          <p className="acad-answer__reason">{result.reason}</p>
          {result.status === "reachable" && result.needed !== null && <Gauge needed={result.needed} current={result.current} max={scale.maxPoint} />}
        </div>
      ) : (
        <p className="acad-muted">Pick a class or type a CGPA, and you&rsquo;ll see the average you need from here on, worked out exactly.</p>
      )}
    </section>
  );
}

/** Where the needed average sits against the CGPA so far. */
function Gauge({ needed, current, max }: { needed: number; current: number | null; max: number }) {
  const at = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className="acad-gauge" aria-hidden="true">
      <div className="acad-gauge__track">
        {current !== null && <span className="acad-gauge__now" style={{ left: at(current) }} />}
        <span className="acad-gauge__need" style={{ left: at(needed) }} />
      </div>
      <div className="acad-gauge__legend">
        {current !== null && <span className="acad-gauge__key acad-gauge__key--now">So far {current.toFixed(2)}</span>}
        <span className="acad-gauge__key acad-gauge__key--need">Needed {needed.toFixed(2)}</span>
      </div>
    </div>
  );
}

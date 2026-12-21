"use client";

import { useState } from "react";
import { Plus, X } from "@phosphor-icons/react";
import { parseGradingScale } from "@/lib/domain/academic-planning/schema";
import type { GradingScale } from "@/lib/domain/academic-planning/types";

interface Row {
  a: string;
  b: string;
  c: string;
}

const toGradeRows = (s: GradingScale): Row[] => s.grades.map((g) => ({ a: g.grade, b: String(g.point), c: g.min === undefined ? "" : String(g.min) }));
const toClassRows = (s: GradingScale): Row[] => s.classes.map((c) => ({ a: c.name, b: String(c.min), c: "" }));

/** Builds a scale from the rows, or says what is wrong. Points run highest first; score bands are optional. */
function build(base: GradingScale, grades: Row[], classes: Row[]): { scale: GradingScale } | { problem: string } {
  const g = grades.filter((r) => r.a.trim() || r.b.trim());
  if (g.length < 2) return { problem: "Add at least two grades." };
  if (g.some((r) => !r.a.trim() || r.b.trim() === "" || !Number.isFinite(Number(r.b)))) return { problem: "Each grade needs a letter and its points." };
  const withBands = g.some((r) => r.c.trim() !== "");
  if (withBands && g.some((r) => r.c.trim() === "" || !Number.isFinite(Number(r.c)))) return { problem: "Give a lowest score for every grade, or for none." };
  const cl = classes.filter((r) => r.a.trim() || r.b.trim());
  if (cl.some((r) => !r.a.trim() || r.b.trim() === "" || !Number.isFinite(Number(r.b)))) return { problem: "Each class needs a name and its lowest CGPA." };
  const scale: GradingScale = {
    ...base,
    maxPoint: Number(g[0].b),
    grades: g.map((r) => ({ grade: r.a.trim().toUpperCase(), point: Number(r.b), ...(withBands ? { min: Number(r.c) } : {}) })),
    classes: cl.map((r) => ({ name: r.a.trim(), min: Number(r.b) })),
  };
  const parsed = parseGradingScale(scale);
  return parsed ? { scale: parsed } : { problem: "Put grades from the most points to the fewest, and classes from highest to lowest." };
}

export function CustomScaleEditor({ scale, onChange }: { scale: GradingScale; onChange: (scale: GradingScale) => void }) {
  const [grades, setGrades] = useState<Row[]>(() => toGradeRows(scale));
  const [classes, setClasses] = useState<Row[]>(() => toClassRows(scale));
  const [problem, setProblem] = useState<string | null>(null);

  const apply = (nextGrades: Row[], nextClasses: Row[]) => {
    setGrades(nextGrades);
    setClasses(nextClasses);
    const result = build(scale, nextGrades, nextClasses);
    if ("scale" in result) {
      setProblem(null);
      onChange(result.scale);
    } else setProblem(result.problem);
  };
  const edit = (list: Row[], i: number, key: keyof Row, value: string) => list.map((r, j) => (j === i ? { ...r, [key]: value } : r));

  return (
    <div className="acad-custom">
      <div className="acad-custom__block">
        <h3>Grades</h3>
        <div className="acad-custom__head" aria-hidden="true">
          <span>Grade</span>
          <span>Points</span>
          <span>Lowest score</span>
        </div>
        {grades.map((r, i) => (
          <div className="acad-custom__row" key={i}>
            <input className="input input--sm" aria-label={`Grade ${i + 1} letter`} maxLength={4} value={r.a} onChange={(e) => apply(edit(grades, i, "a", e.target.value), classes)} />
            <input className="input input--sm" aria-label={`Grade ${i + 1} points`} inputMode="decimal" value={r.b} onChange={(e) => apply(edit(grades, i, "b", e.target.value), classes)} />
            <input className="input input--sm" aria-label={`Grade ${i + 1} lowest score (optional)`} inputMode="numeric" placeholder="optional" value={r.c} onChange={(e) => apply(edit(grades, i, "c", e.target.value), classes)} />
            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove grade ${r.a || i + 1}`} onClick={() => apply(grades.filter((_, j) => j !== i), classes)}>
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => apply([...grades, { a: "", b: "", c: "" }], classes)} disabled={grades.length >= 15}>
          <Plus size={16} aria-hidden /> Add a grade
        </button>
      </div>
      <div className="acad-custom__block">
        <h3>Classes</h3>
        <div className="acad-custom__head acad-custom__head--two" aria-hidden="true">
          <span>Class</span>
          <span>Lowest CGPA</span>
        </div>
        {classes.map((r, i) => (
          <div className="acad-custom__row acad-custom__row--two" key={i}>
            <input className="input input--sm" aria-label={`Class ${i + 1} name`} maxLength={60} value={r.a} onChange={(e) => apply(grades, edit(classes, i, "a", e.target.value))} />
            <input className="input input--sm" aria-label={`Class ${i + 1} lowest CGPA`} inputMode="decimal" value={r.b} onChange={(e) => apply(grades, edit(classes, i, "b", e.target.value))} />
            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove class ${r.a || i + 1}`} onClick={() => apply(grades, classes.filter((_, j) => j !== i))}>
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => apply(grades, [...classes, { a: "", b: "", c: "" }])} disabled={classes.length >= 8}>
          <Plus size={16} aria-hidden /> Add a class
        </button>
      </div>
      <p className={problem ? "field__error acad-custom__status" : "acad-muted acad-custom__status"} role="status">
        {problem ?? "Saved as you type. Your CGPA and targets use this scale now."}
      </p>
    </div>
  );
}

"use client";

import { Info } from "@phosphor-icons/react";
import type { GradingScale } from "@/lib/domain/academic-planning/types";
import { CustomScaleEditor } from "./custom-scale-editor";

interface Props {
  scales: GradingScale[];
  scaleId: string;
  custom: GradingScale | null;
  onScale: (id: string) => void;
  onCustom: (scale: GradingScale) => void;
}

/** Which grading scale the student's school uses. Content scales are shown in full; a custom one can be typed in. */
export function ScalePanel({ scales, scaleId, custom, onScale, onCustom }: Props) {
  const active = scaleId === "custom" ? custom : scales.find((s) => s.id === scaleId) ?? null;
  return (
    <section className="acad-section" aria-labelledby="acad-scale">
      <div className="acad-section__head">
        <div>
          <h2 id="acad-scale">Grading scale</h2>
          <p>Grades, points and classes differ between schools. Pick the one in your student handbook.</p>
        </div>
      </div>
      <div className="acad-scale card">
        <fieldset className="acad-scale__choices">
          <legend className="sr-only">Grading scale</legend>
          {scales.map((s) => (
            <label key={s.id} className="acad-scale__choice" data-on={scaleId === s.id || undefined}>
              <input type="radio" name="acad-scale" value={s.id} checked={scaleId === s.id} onChange={() => onScale(s.id)} />
              <span>
                <strong>{s.shortName}</strong>
                <span className="acad-muted">
                  {s.grades.map((g) => g.grade).join(" ")} · max {s.maxPoint.toFixed(2)}
                </span>
              </span>
            </label>
          ))}
          <label className="acad-scale__choice" data-on={scaleId === "custom" || undefined}>
            <input type="radio" name="acad-scale" value="custom" checked={scaleId === "custom"} onChange={() => (custom ? onScale("custom") : onCustom(starterScale(scales[0])))} />
            <span>
              <strong>My school&rsquo;s own</strong>
              <span className="acad-muted">Type in the grades and classes</span>
            </span>
          </label>
        </fieldset>

        {active && scaleId !== "custom" && (
          <div className="acad-scale__detail">
            <ScaleTable scale={active} />
            {active.note && <p className="acad-muted">{active.note}</p>}
            {!active.checked && (
              <p className="acad-scale__check">
                <Info size={16} aria-hidden /> Check this matches your school&rsquo;s handbook. If yours differs, choose &ldquo;My school&rsquo;s own&rdquo; and type it in.
              </p>
            )}
          </div>
        )}
        {scaleId === "custom" && custom && <CustomScaleEditor scale={custom} onChange={onCustom} />}
      </div>
    </section>
  );
}

function ScaleTable({ scale }: { scale: GradingScale }) {
  return (
    <div className="acad-scale__tables">
      <table className="acad-mini">
        <caption className="sr-only">Grades on the {scale.name}</caption>
        <thead>
          <tr>
            <th scope="col">Grade</th>
            <th scope="col">Score</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {scale.grades.map((g, i) => (
            <tr key={g.grade}>
              <th scope="row">{g.grade}</th>
              <td className="num">{g.min === undefined ? "–" : i === 0 ? `${g.min}+` : `${g.min}–${(scale.grades[i - 1].min ?? 100) - 1}`}</td>
              <td className="num">{g.point}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="acad-mini">
        <caption className="sr-only">Classes on the {scale.name}</caption>
        <thead>
          <tr>
            <th scope="col">Class</th>
            <th scope="col">CGPA</th>
          </tr>
        </thead>
        <tbody>
          {scale.classes.map((c, i) => (
            <tr key={c.name}>
              <th scope="row">{c.name}</th>
              <td className="num">{i === 0 ? `${c.min.toFixed(2)}+` : `${c.min.toFixed(2)}–${(scale.classes[i - 1].min - 0.01).toFixed(2)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A custom scale starts as a copy of the first content scale, ready to edit. */
function starterScale(from: GradingScale | undefined): GradingScale {
  return {
    id: "custom",
    name: "My school's scale",
    shortName: "My school's own",
    institutionType: "custom",
    maxPoint: from?.maxPoint ?? 5,
    grades: (from?.grades ?? [{ grade: "A", point: 5, min: 70 }, { grade: "F", point: 0, min: 0 }]).map((g) => ({ ...g })),
    classes: (from?.classes ?? []).map((c) => ({ ...c })),
    checked: false,
  };
}

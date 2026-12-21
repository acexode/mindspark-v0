import type { CSSProperties } from "react";
import { cgpaTrail, classFor, semesterLabel } from "@/lib/domain/academic-planning/gpa";
import type { AcademicSemester, GradingScale } from "@/lib/domain/academic-planning/types";

const fmt = (v: number) => v.toFixed(2);

/** The CGPA on the deep sidebar ink, with the classes of degree drawn as a ruler from 0 to the scale's maximum. */
export function GpaHero(props: { scale: GradingScale; current: number | null; projected: number | null; units: number; semesters: AcademicSemester[]; target: number | null }) {
  const { scale, current, projected, units, semesters, target } = props;
  const cls = classFor(current, scale);
  const graded = cgpaTrail(semesters, scale).filter((t) => t.gpa !== null);
  const last = graded.at(-1);
  const lastSemester = last ? semesters.find((s) => s.id === last.semesterId) : undefined;

  return (
    <div className="acad-hero">
      <div className="acad-hero__top">
        <div>
          <span className="acad-hero__label">Cumulative GPA</span>
          {current !== null ? (
            <>
              <div className="acad-hero__score">
                <b className="num">{fmt(current)}</b>
                <span>out of {fmt(scale.maxPoint)}</span>
              </div>
              <p className="acad-hero__class">{cls ? cls.name : scale.classes.length ? "Below the lowest class for now" : "No classes set on this scale"}</p>
              <p className="acad-hero__reason">
                From {units} graded unit{units === 1 ? "" : "s"} over {graded.length} semester{graded.length === 1 ? "" : "s"}.
                {last && lastSemester ? ` ${semesterLabel(lastSemester)}: GPA ${fmt(last.gpa!)}.` : ""}
              </p>
            </>
          ) : (
            <div className="acad-hero__empty">
              <h2>Your CGPA appears here</h2>
              <p>Add a semester with at least one grade. Everything is worked out as you type, on the {scale.name.toLowerCase()}.</p>
            </div>
          )}
        </div>
        {projected !== null && (
          <div className="acad-hero__side">
            <b className="num">{fmt(projected)}</b>
            <span>if your expected grades come true</span>
          </div>
        )}
      </div>
      <ClassRuler scale={scale} current={current} projected={projected} target={target} />
    </div>
  );
}

function ClassRuler({ scale, current, projected, target }: { scale: GradingScale; current: number | null; projected: number | null; target: number | null }) {
  const max = scale.maxPoint;
  // Classes are highest first; draw them left to right, from the lowest class line up to the maximum.
  const ascending = [...scale.classes].reverse();
  const at = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className="class-ruler" role="img" aria-label={rulerLabel(scale, current, target)}>
      <div className="class-ruler__track" aria-hidden="true">
        {ascending.map((c, i) => {
          const to = ascending[i + 1]?.min ?? max;
          return (
            <span key={c.name} className="class-ruler__band" data-top={i === ascending.length - 1 || undefined} style={{ left: at(c.min), width: `calc(${at(to)} - ${at(c.min)})` } as CSSProperties}>
              <span>{shortClass(c.name)}</span>
            </span>
          );
        })}
        {target !== null && <span className="class-ruler__target" style={{ left: at(target) }} />}
        {projected !== null && <span className="class-ruler__ghost" style={{ left: at(projected) }} />}
        {current !== null && <span className="class-ruler__now" style={{ left: at(current) }} />}
      </div>
      <div className="class-ruler__ticks" aria-hidden="true">
        <span>0</span>
        {target !== null && (
          <span className="class-ruler__tick-target" data-end={target / max > 0.75 || undefined} style={{ left: at(target) }}>
            Target {fmt(target)}
          </span>
        )}
        {(target === null || target / max <= 0.75) && <span>{fmt(max)}</span>}
      </div>
    </div>
  );
}

const SHORT: Record<string, string> = { "First Class": "First", "Second Class Upper": "2:1", "Second Class Lower": "2:2", "Third Class": "Third", "Upper Credit": "Upper credit", "Lower Credit": "Lower credit" };
const shortClass = (name: string) => SHORT[name] ?? name;

function rulerLabel(scale: GradingScale, current: number | null, target: number | null): string {
  const lines = scale.classes.map((c) => `${c.name} from ${fmt(c.min)}`).join(", ");
  return `Classes on this scale: ${lines}.${current !== null ? ` Your CGPA is ${fmt(current)}.` : ""}${target !== null ? ` Your target is ${fmt(target)}.` : ""}`;
}

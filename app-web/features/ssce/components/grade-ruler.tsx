import type { CSSProperties } from "react";
import type { GradeBand } from "@/lib/domain/ssce/types";

interface Dot {
  subjectId: string;
  short: string;
  accent: string;
  percent: number;
}

/** The 0–100 scale cut into WAEC grade bands, the credit line marked, each subject placed at its estimate. */
export function GradeRuler({ bands, creditGrade, dots }: { bands: GradeBand[]; creditGrade: string; dots: Dot[] }) {
  const credit = bands.find((b) => b.grade === creditGrade)?.min ?? 50;
  // Bands are highest first; draw them left to right from 0.
  const ascending = [...bands].reverse();
  return (
    <div className="grade-ruler" style={{ "--credit": credit } as CSSProperties}>
      <div className="grade-ruler__track" aria-hidden="true">
        {ascending.map((b, i) => {
          const to = ascending[i + 1]?.min ?? 100;
          return (
            <span
              key={b.grade}
              className="grade-ruler__band"
              data-credit={b.min >= credit || undefined}
              style={{ "--from": b.min, "--to": to } as CSSProperties}
              title={`${b.grade}: ${b.min}–${to === 100 ? 100 : to - 1}%`}
            >
              <span>{b.grade}</span>
            </span>
          );
        })}
      </div>
      <span className="grade-ruler__credit">
        <span>Credit</span>
      </span>
      <ul className="grade-ruler__dots" aria-label="Objective estimate by subject">
        {dots.map((d, i) => (
          <li key={d.subjectId} style={{ "--at": d.percent, "--s": d.accent, "--row": i % 2 } as CSSProperties}>
            <span className="grade-ruler__dot" aria-hidden="true" />
            <span className="grade-ruler__label">
              {d.short} <b className="num">{d.percent}%</b>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

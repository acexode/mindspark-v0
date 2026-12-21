import { ArrowDownRight, ArrowRight, ArrowUpRight } from "@phosphor-icons/react";
import type { SubjectLine } from "@/lib/domain/academic-planning/terms";

/** Each subject's latest score and how it moved since the term before. */
export function SubjectTable({ lines }: { lines: SubjectLine[] }) {
  return (
    <section className="acad-section" aria-labelledby="acad-subjects">
      <div className="acad-section__head">
        <div>
          <h2 id="acad-subjects">Subject by subject</h2>
          <p>Your latest score in each, and the change since the term before</p>
        </div>
      </div>
      <ul className="acad-subjects card">
        {lines.map((l) => (
          <li key={l.key}>
            <span className="acad-subjects__name">{l.name}</span>
            <span className="acad-subjects__bar" aria-hidden>
              <span style={{ width: `${l.latest}%` }} />
            </span>
            <b className="num">{l.latest}%</b>
            <Change value={l.change} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="acad-change acad-muted">first score</span>;
  const rounded = Math.round(value * 10) / 10;
  if (Math.abs(rounded) < 1)
    return (
      <span className="acad-change" data-dir="flat">
        <ArrowRight size={14} aria-hidden /> steady
      </span>
    );
  return (
    <span className="acad-change" data-dir={rounded > 0 ? "up" : "down"}>
      {rounded > 0 ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}
      {rounded > 0 ? "up" : "down"} {Math.abs(rounded)}
    </span>
  );
}

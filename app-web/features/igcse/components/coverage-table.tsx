import { CaretDown } from "@phosphor-icons/react/dist/ssr";
import type { Route } from "next";
import Link from "next/link";
import type { SectionCoverage } from "@/lib/domain/igcse/coverage";
import { percentOf } from "@/lib/domain/igcse/score";

/** The syllabus, part by part: how much has been tried and how many marks were kept, opening onto its lines. */
export function CoverageTable({ sections }: { sections: SectionCoverage[] }) {
  return (
    <div className="ig-cover">
      {sections.map((s) => (
        <details key={s.id}>
          <summary>
            <CaretDown size={16} aria-hidden="true" />
            <span className="ig-cover__name">{s.name}</span>
            <span className="ig-cover__done">
              {s.done} of {s.questions} questions
            </span>
            <span className="ig-bar" aria-hidden="true">
              <i style={{ width: `${percentOf(s.got, s.outOf)}%` }} />
            </span>
            <span className="ig-cover__marks">{s.outOf > 0 ? `${s.got} of ${s.outOf} marks` : "Not tried yet"}</span>
          </summary>
          <div className="ig-cover__open">
            <ul>
              {s.lines.map((line) => (
                <li key={line.id}>
                  <span>{line.code}</span>
                  {line.questions > 0 ? <Link href={`/igcse/practice?section=${s.id}&line=${line.id}` as Route}>{line.title}</Link> : <span className="ig-cover__none">{line.title}</span>}
                  <span>{line.questions === 0 ? "Lesson only" : line.outOf > 0 ? `${line.got} of ${line.outOf} marks` : "Not tried yet"}</span>
                </li>
              ))}
            </ul>
            {s.questions > 0 && (
              <Link className="btn btn--secondary btn--sm" href={`/igcse/practice?section=${s.id}` as Route}>
                Practise {s.name.charAt(0).toLowerCase() + s.name.slice(1)}
              </Link>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

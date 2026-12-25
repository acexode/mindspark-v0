import type { SectionTally } from "@/lib/domain/igcse/types";

/** Marks by part of the syllabus: solid for what the computer gave, lighter for what the student ticked. */
export function SectionMarks({ sections, names }: { sections: SectionTally[]; names: Record<string, string> }) {
  return (
    <ul className="ig-marks">
      {sections.map((s) => (
        <li key={s.sectionId}>
          <span>{names[s.sectionId] ?? s.sectionId}</span>
          <span className="ig-bar" aria-hidden="true">
            <i style={{ width: `${(100 * s.computer) / s.outOf}%` }} />
            <i data-own="" style={{ width: `${(100 * s.ticked) / s.outOf}%` }} />
          </span>
          <b>
            {s.computer + s.ticked}
            <span className="sr-only"> of </span>
            <small aria-hidden="true">/</small>
            <small>{s.outOf}</small>
          </b>
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";
import { placeWords } from "@/lib/domain/school-results/words";

export interface ClassTableRow {
  id: string;
  name: string;
  /** Subject key -> total and grade. */
  cells: Record<string, { total: number; grade: string }>;
  average: number | null;
  position?: number;
  corrected?: boolean;
}

/** The class's totals on one screen: students down, subjects across. */
export function ClassTable({ subjects, rows, hrefOf, places }: { subjects: Array<{ key: string; name: string }>; rows: ClassTableRow[]; hrefOf?: (id: string) => string; places: boolean }) {
  return (
    <div className="sch-tablewrap res-class__wrap" tabIndex={0} role="region" aria-label="Every total, by student">
      <table className="res-class">
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col" className="res-class__sum">
              <span>Average</span>
            </th>
            {places && (
              <th scope="col" className="res-class__sum">
                <span>Place</span>
              </th>
            )}
            {subjects.map((s) => (
              <th scope="col" key={s.key}>
                <span>{s.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">
                {hrefOf ? <Link href={hrefOf(r.id)}>{r.name}</Link> : r.name}
                {r.corrected && <span>Corrected</span>}
              </th>
              <td className="res-class__sum">{r.average === null ? "–" : r.average.toFixed(1)}</td>
              {places && <td className="res-class__sum">{r.position ? placeWords(r.position) : "–"}</td>}
              {subjects.map((s) => {
                const c = r.cells[s.key];
                return (
                  <td key={s.key} data-empty={!c || undefined}>
                    {c ? (
                      <>
                        {c.total} <i>{c.grade}</i>
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import { columnsOf } from "@/lib/domain/school-cards/layout";
import { average, figure, markWords, ordinal } from "@/lib/domain/school-cards/words";
import type { ReportCard } from "@/lib/domain/school-results/types";

const or = (n: number | null | undefined) => (n === null || n === undefined ? "–" : figure(n));

/** Every subject and its marks. Only the columns the school uses. */
export function SheetMarks({ card, termNames }: { card: ReportCard; termNames: readonly string[] }) {
  const cols = columnsOf(card);
  return (
    <table className="rc-marks" data-wide={!cols.remark || undefined}>
      <thead>
        <tr>
          <th scope="col">Subject</th>
          {cols.parts.map((p) => (
            <th key={p.key} scope="col">
              {p.name} <span>/ {p.max}</span>
            </th>
          ))}
          <th scope="col" data-main>
            Total <span>/ 100</span>
          </th>
          <th scope="col">Grade</th>
          {cols.position && <th scope="col">Place</th>}
          {cols.comparisons && (
            <>
              <th scope="col">Class average</th>
              <th scope="col">Class highest</th>
              <th scope="col">Class lowest</th>
            </>
          )}
          {cols.earlier.map((t) => (
            <th key={t} scope="col">
              {termNames[t] ?? `Term ${t + 1}`} total
            </th>
          ))}
          {cols.year && <th scope="col">{card.yearSoFar ? "Average so far" : "Year average"}</th>}
          {cols.remark && (
            <th scope="col" data-words>
              Remark
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {card.subjects.map((s) => (
          <tr key={s.key}>
            <th scope="row">{s.name}</th>
            {cols.parts.map((p) => (
              <td key={p.key}>{markWords(s.marks[p.key])}</td>
            ))}
            <td data-main>{figure(s.total)}</td>
            <td data-grade>{s.grade}</td>
            {cols.position && <td>{s.position === undefined ? "–" : ordinal(s.position)}</td>}
            {cols.comparisons && (
              <>
                <td>{s.classAverage === undefined ? "–" : average(s.classAverage)}</td>
                <td>{or(s.highest)}</td>
                <td>{or(s.lowest)}</td>
              </>
            )}
            {cols.earlier.map((t) => (
              <td key={t}>{or(s.terms?.[t])}</td>
            ))}
            {cols.year && <td data-strong>{s.yearAverage === undefined ? "–" : average(s.yearAverage)}</td>}
            {cols.remark && <td data-words>{s.remark}</td>}
          </tr>
        ))}
        {card.subjects.length === 0 && (
          <tr>
            <td colSpan={cols.count} data-words>
              No marks were entered for this student this term.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

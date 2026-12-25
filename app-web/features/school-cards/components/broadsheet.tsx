import { plural } from "@/lib/domain/family/words";
import type { Broadsheet, BroadsheetPage } from "@/lib/domain/school-cards/broadsheet";
import { average, figure, ordinal } from "@/lib/domain/school-cards/words";

interface Props {
  sheet: Broadsheet;
  school: string;
  /** "SS2 Gold". */
  className: string;
  /** "First term, 2026/2027". */
  term: string;
  logo: string | null;
}

/** A name longer than this goes on two smaller lines: a name is never cut. */
const LONG_NAME = 26;

/** The whole class on A4 landscape, over as many pages as it takes. Names and headings are on every page. */
export function BroadsheetPages({ sheet, ...head }: Props) {
  return (
    <div className="rc-paper rc-paper--wide" tabIndex={0} role="group" aria-label="Broadsheet">
      {sheet.pages.map((page, i) => (
        <article key={i} className="bs-page" aria-label={`Page ${i + 1} of ${sheet.pages.length}`}>
          <header className="bs-head">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL the school saved */}
            {head.logo && <img src={head.logo} alt="" />}
            <div>
              <h2>{head.school}</h2>
              <p>
                Broadsheet for {head.className}. {head.term}
              </p>
            </div>
            <p>
              {plural(sheet.students, "student")}{sheet.average !== null && <>, class average {average(sheet.average)}</>}
              {sheet.pages.length > 1 && (
                <span>
                  Page {i + 1} of {sheet.pages.length}
                </span>
              )}
            </p>
          </header>
          <Page page={page} positions={sheet.positions} />
        </article>
      ))}
    </div>
  );
}

function Page({ page: { rows, subjects, figures, totals }, positions }: { page: BroadsheetPage; positions: boolean }) {
  const after = totals ? 2 + Number(positions) : 0;
  const under: Array<[string, (s: BroadsheetPage["subjects"][number]) => string]> = [
    ["Class average", (s) => average(s.average)],
    ["Highest", (s) => figure(s.highest)],
    ["Lowest", (s) => figure(s.lowest)],
    ["Students taking it", (s) => String(s.taking)],
  ];
  return (
    <table className="bs-table">
      <thead>
        <tr>
          <th scope="col" className="bs-no">
            <span className="sr-only">Number</span>
          </th>
          <th scope="col" className="bs-name">
            Student
          </th>
          {subjects.map((s) => (
            <th key={s.key} scope="col" className="bs-subject">
              <span>{s.name}</span>
            </th>
          ))}
          {totals && (
            <>
              <th scope="col">Total</th>
              <th scope="col">Average</th>
              {positions && <th scope="col">Place</th>}
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="bs-no">{r.no}</td>
            <th scope="row" className="bs-name" data-long={r.name.length > LONG_NAME || undefined}>
              {r.name}
            </th>
            {subjects.map((s) => {
              const mark = r.marks[s.key];
              return (
                <td key={s.key}>
                  {mark && (
                    <>
                      {figure(mark.total)} <i>{mark.grade}</i>
                    </>
                  )}
                </td>
              );
            })}
            {totals && (
              <>
                <td data-main>{figure(r.total)}</td>
                <td data-main>{r.taken > 0 ? average(r.average) : ""}</td>
                {positions && <td>{r.position === undefined ? "" : ordinal(r.position)}</td>}
              </>
            )}
          </tr>
        ))}
      </tbody>
      {figures && (
        <tfoot>
          {under.map(([label, of]) => (
            <tr key={label}>
              <td className="bs-no" />
              <th scope="row" className="bs-name">
                {label}
              </th>
              {subjects.map((s) => (
                <td key={s.key}>{of(s)}</td>
              ))}
              {after > 0 && <td colSpan={after} />}
            </tr>
          ))}
        </tfoot>
      )}
    </table>
  );
}

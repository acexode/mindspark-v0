import Link from "next/link";
import { PrintButton } from "@/features/revision/components/print-button";
import { LOW_PERCENT } from "@/lib/domain/classes/analysis";
import { plural } from "@/lib/domain/classes/labels";
import type { Cell, ClassOverview } from "@/lib/domain/classes/overview";
import { dayWords } from "@/lib/domain/classes/schedule";

interface Props {
  classId: string;
  className: string;
  school?: string;
  overview: ClassOverview;
  topicNames: Record<string, string>;
  today: string;
}

const cellText = (cell: Cell) => (typeof cell === "number" ? cell : cell === "absent" ? "–" : cell === "working" ? "…" : "");
const cellWords = (cell: Cell, extra: number) =>
  typeof cell === "number" ? `${cell}%${extra ? `, with ${extra} extra minutes` : ""}` : cell === "absent" ? "did not take it" : cell === "working" ? "still working in extra time" : "had not joined yet";

/** The class across its tests: a mark book, with who has been struggling for a while and the topics that stay weak. */
export function OverviewTab({ classId, className, school, overview, topicNames, today }: Props) {
  const { tests, rows, weakTopics } = overview;
  if (tests.length === 0) {
    return (
      <div className="tch-empty">
        <h2>Your mark book fills in by itself</h2>
        <p>Once a test closes, everyone&apos;s mark appears here in one table. After two or three tests you&apos;ll see who has been struggling for a while, and which topics the class keeps losing marks on.</p>
      </div>
    );
  }
  const notes = rows.filter((r) => r.note);
  const someExtra = rows.some((r) => r.extra.some((n) => n > 0));
  const someWorking = rows.some((r) => r.cells.includes("working"));
  return (
    <div className="rpt-page tch-print">
      <div className="rpt-toolbar no-print">
        <p>Marks are percentages. A dash means the student did not take that test.</p>
        <PrintButton label="Print the mark book" />
      </div>
      <article className="rpt-sheet">
        <header className="rpt-head">
          <span className="rpt-school-name">{school ?? "Mindspark"}</span>
          <p className="rpt-head__kind">Mark book · {today}</p>
        </header>
        <div className="rpt-who">
          <h2 className="tch-sheet__title">{className}</h2>
          <p className="rpt-who__meta">
            {plural(rows.length, "student")}, {plural(tests.length, "test")}
          </p>
        </div>

        {(notes.length > 0 || weakTopics.length > 0) && (
          <div className="rpt-cols">
            <section className="rpt-block" aria-labelledby="ov-notes">
              <h2 id="ov-notes">Worth a word</h2>
              {notes.length === 0 ? (
                <p className="rpt-empty">Nobody has been struggling over several tests.</p>
              ) : (
                <ul className="tch-help tch-help--lines">
                  {notes.map((r) => (
                    <li key={r.memberId}>
                      <b>{r.name}</b>
                      <span>{r.note}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rpt-block" aria-labelledby="ov-topics">
              <h2 id="ov-topics">Topics that stay weak</h2>
              {weakTopics.length === 0 ? (
                <p className="rpt-empty">The class got at least half of every topic tested.</p>
              ) : (
                <ul className="tch-topics">
                  {weakTopics.map((t) => (
                    <li key={t.subtopicId}>
                      <b>{topicNames[t.subtopicId]}</b>
                      <span className="num">{t.percent}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        <div className="tch-scroll" tabIndex={0} role="region" aria-label="Mark book">
          <table className="tch-table tch-book">
            <thead>
              <tr>
                <th scope="col">Student</th>
                {tests.map((t) => (
                  <th scope="col" key={t.id}>
                    <Link href={`/teach/classes/${classId}/tests/${t.id}`}>{t.title}</Link>
                    <small>{dayWords(t.closesAt)}</small>
                  </th>
                ))}
                <th scope="col">Average</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.memberId}>
                  <th scope="row">{r.name}</th>
                  {r.cells.map((cell, i) => (
                    <td key={tests[i]!.id} data-low={(typeof cell === "number" && cell < LOW_PERCENT) || undefined}>
                      <span aria-hidden="true">
                        {r.extra[i]! > 0 && <small className="tch-extra">+{r.extra[i]}</small>}
                        {cellText(cell)}
                      </span>
                      <span className="visually-hidden">{cellWords(cell, r.extra[i]!)}</span>
                    </td>
                  ))}
                  <td>{r.average === null ? "" : r.average}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Class average</th>
                {tests.map((t) => (
                  <td key={t.id}>{t.average}</td>
                ))}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        {(someExtra || someWorking) && (
          <p className="tch-key">
            {someExtra && "A small number before a mark, like +15, is the extra minutes that student was given. "}
            {someWorking && "… means they are still working in extra time."}
          </p>
        )}
        <footer className="rpt-foot">
          <span>For the teacher&apos;s use. Please don&apos;t display it where students can compare marks.</span>
          <span>Mindspark</span>
        </footer>
      </article>
    </div>
  );
}

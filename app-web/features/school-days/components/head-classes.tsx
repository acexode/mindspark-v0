import Link from "next/link";
import type { HeadClass } from "@/lib/domain/school-days/head";
import { MIN_STUDENTS } from "@/lib/domain/school-lists/learning";

/** Every class in one line: who is in today, and how much they are using Mindspark. */
export function HeadClasses({ at, classes }: { at: string; classes: HeadClass[] }) {
  if (classes.every((c) => c.students === 0)) return null;
  const blank = (words: string) => <span data-empty>{words}</span>;
  return (
    <section className="tch-section" aria-labelledby="head-classes">
      <div className="tch-section__head">
        <h2 id="head-classes">Class by class</h2>
        <Link href={`${at}/registers`}>Registers</Link>
      </div>
      <div className="sch-tablewrap">
        <table className="sch-table sch-table--links sch-table--stack hd-table">
          <thead>
            <tr>
              <th scope="col">Class</th>
              <th scope="col" className="sch-table__num">
                Students
              </th>
              <th scope="col">In school today</th>
              <th scope="col">Studied here, last 7 days</th>
              <th scope="col" className="sch-table__num">
                Answers each
              </th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.id}>
                <th scope="row">
                  <Link href={`${at}/students/learning?class=${c.id}`}>{c.name}</Link>
                </th>
                <td className="sch-table__num" data-label="Students">
                  {c.students === 0 ? blank("None yet") : c.students}
                </td>
                <td data-label="In school today">
                  {c.register ? (
                    <>
                      {c.register.here + c.register.late} <small>of {c.register.here + c.register.late + c.register.absent}</small>
                    </>
                  ) : (
                    blank(c.students === 0 ? "–" : "No register yet")
                  )}
                </td>
                <td data-label="Studied, 7 days">
                  {c.usage ? (
                    <span className="hd-use">
                      <i style={{ "--part": `${Math.round((c.usage.studied / c.usage.of) * 100)}%` } as React.CSSProperties} aria-hidden />
                      <span>
                        {c.usage.studied} <small>of {c.usage.of}</small>
                      </span>
                    </span>
                  ) : (
                    blank(c.students === 0 ? "–" : "Too few share")
                  )}
                </td>
                <td className="sch-table__num" data-label="Answers each">
                  {c.usage ? c.usage.answers : blank("–")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hd-quiet">Study counts only students who agreed to share, and a class gets a figure from {MIN_STUDENTS} of them up. You see totals, never one student&apos;s learning.</p>
    </section>
  );
}

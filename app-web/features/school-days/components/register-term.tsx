import Link from "next/link";
import type { Route } from "next";
import type { RegisterTerm as Term } from "@/lib/server/school-days/register";

const SHOWN = 15;

/** The term so far: each day's register to open or fill in, and each student's own count. */
export function RegisterTerm({ term, hrefOf }: { term: Term; hrefOf: (day: string) => string }) {
  const taken = term.days.filter((d) => d.taken).length;
  const row = (d: Term["days"][number]) => (
    <tr key={d.day}>
      <th scope="row">
        <Link href={hrefOf(d.day) as Route}>{d.dayName}</Link>
      </th>
      {d.taken ? (
        <>
          <td className="num">{d.taken.absent}</td>
          <td className="num">{d.taken.late}</td>
          <td className="num">{d.taken.here}</td>
          <td className="reg-by">{d.taken.by}</td>
        </>
      ) : (
        <td colSpan={4} className="reg-none">
          Not taken
        </td>
      )}
    </tr>
  );
  const table = (days: Term["days"], label: string) => (
    <table className="reg-table" aria-label={label}>
      <thead>
        <tr>
          <th scope="col">Day</th>
          <th scope="col" className="num">
            Absent
          </th>
          <th scope="col" className="num">
            Late
          </th>
          <th scope="col" className="num">
            Here
          </th>
          <th scope="col" className="reg-by">
            Taken by
          </th>
        </tr>
      </thead>
      <tbody>{days.map(row)}</tbody>
    </table>
  );
  return (
    <div className="reg-term">
      <section className="tch-section" aria-labelledby="reg-days">
        <div>
          <h2 id="reg-days">Each day</h2>
          <p className="reg-note">Open a day to see it, correct it or fill it in. If school was closed that day, leave it.</p>
        </div>
        {term.days.length === 0 ? <p className="reg-empty">The term has just begun. Each day appears here once it comes.</p> : table(term.days.slice(0, SHOWN), "Each day")}
        {term.days.length > SHOWN && (
          <details className="reg-more">
            <summary>{term.days.length - SHOWN} earlier days</summary>
            {table(term.days.slice(SHOWN), "Earlier days")}
          </details>
        )}
      </section>
      <section className="tch-section" aria-labelledby="reg-students">
        <div>
          <h2 id="reg-students">Each student this term</h2>
          <p className="reg-note">Those away most come first. Someone who joined later is counted from their first register.</p>
        </div>
        {taken === 0 || term.students.length === 0 ? (
          <p className="reg-empty">Nothing to count until a register has been taken.</p>
        ) : (
          <table className="reg-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="num">
                  Absent
                </th>
                <th scope="col" className="num">
                  Late
                </th>
                <th scope="col" className="num">
                  In school
                </th>
              </tr>
            </thead>
            <tbody>
              {term.students.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th>
                  <td className="num">{s.absent}</td>
                  <td className="num">{s.late}</td>
                  <td className="num">
                    {s.present} of {s.opened}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

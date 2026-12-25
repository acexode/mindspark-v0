import Link from "next/link";
import type { SchoolPass } from "@/lib/server/schools/access";
import { headLearning } from "@/lib/server/school-days/head";

/** What a whole year finds hard, and how the exam classes are getting on. */
export async function HeadLearning({ pass, at }: { pass: SchoolPass; at: string }) {
  const { hard, exams } = await headLearning(pass);
  const few = <span data-empty>Too few answers</span>;
  return (
    <div className="hd-two">
      <section className="tch-section" aria-labelledby="head-hard">
        <h2 id="head-hard">Topics a whole year finds hard</h2>
        {hard.length === 0 ? (
          <p className="hd-quiet">None stand out yet. A topic shows here when at least three students in a year have practised it and half of them or more find it hard.</p>
        ) : (
          <ul className="hd-hard">
            {hard.map((h) => (
              <li key={`${h.levelId}${h.subject}${h.topic}`}>
                <span>{h.level}</span>
                <div>
                  <b>{h.topic}</b>
                  <p>
                    {h.subject}. {h.behind} of the {h.counted} who practised it find it hard.
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {exams.length > 0 && (
        <section className="tch-section" aria-labelledby="head-exams">
          <h2 id="head-exams">Ready for the final exams?</h2>
          <table className="reg-table hd-exams">
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col">University entrance, average</th>
                <th scope="col">Five credits or more now</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((e) => (
                <tr key={e.id}>
                  <th scope="row">
                    <Link href={`${at}/students/learning?class=${e.id}`}>{e.name}</Link>
                  </th>
                  <td>{e.entrance ? `${e.entrance.average} of ${e.entrance.outOf}` : few}</td>
                  <td>{e.final ? `${e.final.fiveCredits} of ${e.final.students}` : few}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hd-quiet">Worked out from exam practice in Mindspark by students who agreed to share. It shows what to work on. It isn&apos;t a promise of a grade.</p>
        </section>
      )}
    </div>
  );
}

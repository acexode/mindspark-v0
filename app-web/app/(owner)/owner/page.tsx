import { AnswerButtons } from "@/features/owner/components/answer-buttons";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { placeWords } from "@/lib/domain/schools/names";
import { requireOwner } from "@/lib/server/adults/access";
import { ACTIVE_DAYS, ownersList, type OwnersSchool } from "@/lib/server/schools/owner";

export const metadata = { title: "Schools — Mindspark" };

const when = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(Date.parse(iso));
const place = ({ school }: OwnersSchool) => `${placeWords(school)}, ${getCountry(school.country).name}`;

function SignedUp({ line }: { line: OwnersSchool }) {
  const role = line.by?.said.replace(/^Signed the school up as /, "");
  return (
    <>
      {line.by ? `${line.by.name}, ${role}` : "Someone who has since left"}
      <span>{when(line.school.createdAt, getCountry(line.school.country).timeZone)}</span>
    </>
  );
}

export default async function OwnerPage() {
  await requireOwner();
  const { waiting, approved, refused } = await ownersList();
  return (
    <section className="page tch">
      <header className="tch-head">
        <div>
          <h1>Schools</h1>
          <p>{waiting.length > 0 ? `${plural(waiting.length, "school is", "schools are")} waiting for your call. Until you approve one, it can't invite staff or add a student.` : "No school is waiting for a call."}</p>
        </div>
      </header>

      {waiting.length > 0 && (
        <section className="tch-section" aria-labelledby="waiting-title">
          <h2 id="waiting-title">Waiting for a call</h2>
          <ul className="own-waiting">
            {waiting.map((line) => (
              <li key={line.school.id}>
                <div className="own-waiting__who">
                  <h3>{line.school.name}</h3>
                  <p>{place(line)}</p>
                  {line.alike.length > 0 && <p className="own-waiting__alike">Same name or phone number as {line.alike.join("; ")}.</p>}
                </div>
                <p className="own-waiting__by">
                  <SignedUp line={line} />
                </p>
                <a className="own-waiting__phone num" href={`tel:${line.school.phone.replace(/[^\d+]/g, "")}`}>
                  {line.school.phone}
                </a>
                <AnswerButtons schoolId={line.school.id} name={line.school.name} person={line.by?.name ?? "the person who signed it up"} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="tch-section" aria-labelledby="approved-title">
        <div className="tch-section__head">
          <h2 id="approved-title">Approved</h2>
          <p>Active: students who answered or finished something in the last {ACTIVE_DAYS} days.</p>
        </div>
        {approved.length === 0 ? (
          <p className="sch-none">None yet. A school appears here once you approve it.</p>
        ) : (
          <div className="sch-tablewrap">
            <table className="sch-table">
              <thead>
                <tr>
                  <th scope="col">School</th>
                  <th scope="col" className="sch-table__wide">Phone</th>
                  <th scope="col" className="sch-table__num">Staff</th>
                  <th scope="col" className="sch-table__num sch-table__wide">Classes</th>
                  <th scope="col" className="sch-table__num">Students</th>
                  <th scope="col" className="sch-table__num">Active</th>
                </tr>
              </thead>
              <tbody>
                {approved.map((line) => (
                  <tr key={line.school.id}>
                    <th scope="row">
                      {line.school.name}
                      <span>{place(line)}</span>
                    </th>
                    <td className="sch-table__wide num">{line.school.phone}</td>
                    <td className="sch-table__num">{line.staff}</td>
                    <td className="sch-table__num sch-table__wide">{line.classes}</td>
                    <td className="sch-table__num">{line.students}</td>
                    <td className="sch-table__num">{line.active}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {refused.length > 0 && (
        <details className="tch-fold">
          <summary>Not approved ({refused.length})</summary>
          <ul className="own-refused">
            {refused.map((line) => (
              <li key={line.school.id}>
                <b>{line.school.name}</b>
                <span>
                  {place(line)} · {line.school.phone}
                </span>
                <AnswerButtons schoolId={line.school.id} name={line.school.name} person={line.by?.name ?? "the person who signed it up"} again />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

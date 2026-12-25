import Link from "next/link";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import type { SubjectProgress } from "@/lib/domain/school-results/progress";
import { giveBackSubject } from "../../server/results-actions";

interface Props {
  sheetId: string;
  subjects: SubjectProgress[];
  students: number;
  /** Marks page of a subject: this and its key. */
  marksAt: string;
  /** Subjects can still be given back: nobody has approved the results. */
  open: boolean;
  dayWords: (iso: string) => string;
}

/** Every subject the class takes, who marks it, and how far it has got. */
export function SubjectProgressTable({ sheetId, subjects, students, marksAt, open, dayWords }: Props) {
  if (subjects.length === 0) return <p className="sch-none">This class has no subjects yet. An administrator chooses them on the class&apos;s page.</p>;
  return (
    <div className="sch-tablewrap">
      <table className="sch-table sch-table--stack res-subjects">
        <thead>
          <tr>
            <th scope="col">Subject</th>
            <th scope="col">Teacher</th>
            <th scope="col">Marks</th>
            <th scope="col">Handed in</th>
            <th scope="col">
              <span className="visually-hidden">What you can do</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {subjects.map((s) => (
            <tr key={s.key}>
              <th scope="row">
                <Link href={`${marksAt}/${encodeURIComponent(s.key)}`}>{s.name}</Link>
              </th>
              <td data-label="Teacher" data-empty={!s.teacher || undefined}>
                {s.teacher ?? "Nobody yet"}
              </td>
              <td data-label="Marks" data-empty={s.taking === 0 || undefined} className="num">
                {s.taking === 0 ? "None yet" : s.handedIn ? `${s.taking} of ${students} students` : `${s.complete} of ${students} complete`}
              </td>
              <td data-label="Handed in" data-empty={!s.handedIn || undefined}>
                {s.handedIn ? `${dayWords(s.handedIn.at)}${s.handedIn.by && s.handedIn.by !== s.teacher ? `, by ${s.handedIn.by}` : ""}` : "Not yet"}
              </td>
              <td className="res-subjects__do">
                {open && s.handedIn && (
                  <ConfirmButton action={giveBackSubject.bind(null, sheetId, s.key)} className="btn btn--ghost btn--sm" label={`Give back ${s.name}`} title={`Give ${s.name} back?`} body={<p>The marks can be changed again, and it has to be handed in once more before the results are approved. No mark is lost.</p>} confirm="Give it back">
                    Give back
                  </ConfirmButton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

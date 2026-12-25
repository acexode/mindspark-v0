import { notFound } from "next/navigation";
import { getCountry } from "@/lib/content/countries";
import { BackLink } from "@/features/school-lists/components/back-link";
import { StudentEdit, StudentLeaving } from "@/features/school-lists/components/student-edit";
import { LinkedAdults } from "@/features/school-lists/components/linked-adults";
import { StudentHelp } from "@/features/school-lists/components/student-help";
import { LOGIN_WORDS } from "@/lib/domain/school-lists/status";
import { dayIn, momentIn } from "@/lib/domain/school-lists/when";
import { requireList, studentAccess } from "@/lib/server/school-lists/access";
import { adultsWeLinked } from "@/lib/server/school-lists/parents";
import { choicesOf, listedOne } from "@/lib/server/school-lists/list";
import { siteAddress } from "@/lib/server/school-lists/slip-classes";

export const metadata = { title: "Student — Mindspark" };

export default async function StudentPage({ params }: { params: Promise<{ schoolId: string; studentId: string }> }) {
  const { schoolId, studentId } = await params;
  const pass = await requireList(schoolId);
  const access = await studentAccess(schoolId, studentId);
  if (!access.ok) notFound();
  const student = await listedOne(pass, access.student);
  const { timeZone } = getCountry(pass.school.country);
  const record = access.student.profileId ? (await pass.repo.log(500)).filter((e) => e.aboutId === access.student.profileId).slice(0, 20) : [];
  const adults = await adultsWeLinked(access.student);
  const classes = choicesOf(pass);
  const at = `/school/${pass.school.id}/students`;
  return (
    <section className="page tch tch--narrow">
      <BackLink href={at}>Students</BackLink>
      <header className="tch-head no-print">
        <div>
          <h1>{student.name}</h1>
          <p>
            {student.leftAt ? `Left the school on ${dayIn(student.leftAt, timeZone)}` : student.className}
            {student.admissionNo && `, admission number ${student.admissionNo}`}
          </p>
        </div>
      </header>
      {!student.leftAt && (
        <section className="tch-section" aria-labelledby="st-login">
          <div className="sl-loginhead no-print">
            <h2 id="st-login">Log-in</h2>
            <p>
              {LOGIN_WORDS[student.state]}
              {student.username && (
                <>
                  . Username <b className="sl-user">{student.username}</b>
                </>
              )}
              . {student.agreed ? "Shares their learning with staff." : "Hasn't agreed to share their learning yet."}
            </p>
          </div>
          <StudentHelp key={student.state} schoolId={pass.school.id} school={pass.school.name} site={await siteAddress()} student={student} slipsHref={`${at}/slips?student=${student.id}`} />
        </section>
      )}
      {adults.length > 0 && (
        <section className="tch-section no-print" aria-labelledby="st-adults">
          <h2 id="st-adults">Parents and guardians</h2>
          <LinkedAdults schoolId={pass.school.id} student={{ id: student.id, name: student.name }} adults={adults.map((a) => ({ id: a.id, name: a.name, since: dayIn(a.linkedAt, timeZone) }))} />
        </section>
      )}
      <section className="tch-section no-print" aria-labelledby="st-list">
        <h2 id="st-list">On your list</h2>
        <StudentEdit key={`${student.name}${student.admissionNo}${student.classId}`} schoolId={pass.school.id} student={student} classes={classes} />
      </section>
      <section className="tch-section no-print" aria-labelledby="st-leave">
        <h2 id="st-leave">{student.leftAt ? "Coming back" : "Leaving"}</h2>
        <StudentLeaving schoolId={pass.school.id} student={student} classes={classes} />
      </section>
      {record.length > 0 && (
        <section className="tch-section no-print" aria-labelledby="st-record">
          <h2 id="st-record">Record</h2>
          <ol className="ms-done">
            {record.map((e) => (
              <li key={e.id}>
                <p>{e.said}</p>
                <span>
                  {e.actorName}, {momentIn(e.at, timeZone)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </section>
  );
}

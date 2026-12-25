import { notFound } from "next/navigation";
import { BackLink } from "@/features/school-lists/components/back-link";
import { StudentHelp } from "@/features/school-lists/components/student-help";
import { LOGIN_WORDS } from "@/lib/domain/school-lists/status";
import { requireOwnClass, studentAccess } from "@/lib/server/school-lists/access";
import { choicesOf, listedOne } from "@/lib/server/school-lists/list";
import { siteAddress } from "@/lib/server/school-lists/slip-classes";

export const metadata = { title: "Student — Mindspark" };

/** Log-in help for one student of the class teacher's own class. Changes to the list are an administrator's. */
export default async function OwnStudentPage({ params }: { params: Promise<{ classId: string; studentId: string }> }) {
  const { classId, studentId } = await params;
  const pass = await requireOwnClass(classId);
  const access = await studentAccess(pass.school.id, studentId);
  if (!access.ok || access.student.classId !== classId) notFound();
  const student = await listedOne(pass, access.student);
  const at = `/teach/school/${classId}`;
  return (
    <section className="page tch tch--narrow">
      <BackLink href={at}>{choicesOf(pass)[0]!.name}</BackLink>
      <header className="tch-head no-print">
        <div>
          <h1>{student.name}</h1>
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
      </header>
      <StudentHelp key={student.state} schoolId={pass.school.id} school={pass.school.name} site={await siteAddress()} student={student} slipsHref={`${at}/slips?student=${student.id}`} />
      <p className="sl-quiet no-print">Is the name or class wrong, or have they left? Tell your school&apos;s administrator.</p>
    </section>
  );
}

import { BackLink } from "@/features/school-lists/components/back-link";
import { SlipRun } from "@/features/school-lists/components/slip-run";
import { requireOwnClass } from "@/lib/server/school-lists/access";
import { choicesOf } from "@/lib/server/school-lists/list";
import { siteAddress, slipClasses } from "@/lib/server/school-lists/slip-classes";

export const metadata = { title: "Log-in slips — Mindspark" };

export default async function OwnSlipsPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<{ student?: string }> }) {
  const pass = await requireOwnClass((await params).classId);
  const { student } = await searchParams;
  const at = `/teach/school/${pass.klass.id}`;
  return (
    <section className="page tch">
      <BackLink href={student ? `${at}/students/${student}` : at}>{student ? "Back to the student" : choicesOf(pass)[0]!.name}</BackLink>
      <header className="tch-head no-print">
        <div>
          <h1>Log-in slips</h1>
          <p>Each student gets a username and a password that works once. The slip also has a code for a parent, and one for a student who already uses Mindspark.</p>
        </div>
      </header>
      <SlipRun schoolId={pass.school.id} schoolName={pass.school.name} site={await siteAddress()} classes={await slipClasses(pass, student)} back={at} one={Boolean(student)} />
    </section>
  );
}

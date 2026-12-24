import { BackLink } from "@/features/school-lists/components/back-link";
import { SlipRun } from "@/features/school-lists/components/slip-run";
import { requireList } from "@/lib/server/school-lists/access";
import { siteAddress, slipClasses } from "@/lib/server/school-lists/slip-classes";

export const metadata = { title: "Log-in slips — Mindspark" };

export default async function SlipsPage({ params, searchParams }: { params: Promise<{ schoolId: string }>; searchParams: Promise<{ student?: string }> }) {
  const pass = await requireList((await params).schoolId);
  const { student } = await searchParams;
  const at = `/school/${pass.school.id}/students`;
  return (
    <section className="page tch">
      <BackLink href={student ? `${at}/${student}` : at}>{student ? "Back to the student" : "Students"}</BackLink>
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

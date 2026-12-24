import Link from "next/link";
import { redirect } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { InviteForm } from "@/features/schools/components/invite-form";
import { requireSchool } from "@/lib/server/schools/access";
import { freeWork } from "@/lib/server/schools/overview";
import { namedClasses } from "@/lib/server/schools/view";

export const metadata = { title: "Invite staff — Mindspark" };

export default async function InviteStaffPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const pass = await requireSchool((await params).schoolId, "admin");
  const { school, repo } = pass;
  if (school.status !== "approved") redirect(`/school/${school.id}/staff`);
  const leaderless = (await namedClasses(school, repo)).filter((c) => !c.classTeacherId).map(({ id, name }) => ({ id, name }));
  return (
    <section className="page tch tch--narrow sch">
      <Link href={`/school/${school.id}/staff`} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Staff
      </Link>
      <header className="tch-head">
        <div>
          <h1>Invite someone</h1>
          <p>You get a link that works once, for seven days, and send it to them yourself.</p>
        </div>
      </header>
      <InviteForm schoolId={school.id} school={school.name} work={await freeWork(pass)} leaderless={leaderless} />
    </section>
  );
}

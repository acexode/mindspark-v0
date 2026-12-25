import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { NoticeForm } from "@/features/notices/components/notice-form";
import { requireSchool } from "@/lib/server/schools/access";
import { namedClasses } from "@/lib/server/schools/view";

export const metadata = { title: "Write a notice — Mindspark" };

export default async function NewNoticePage({ params }: { params: Promise<{ schoolId: string }> }) {
  const { school, staff, repo } = await requireSchool((await params).schoolId, "admin-approved");
  const classes = (await namedClasses(school, repo)).map(({ id, name }) => ({ id, name }));
  return (
    <section className="page tch tch--narrow sch">
      <Link href={`/school/${school.id}/notices`} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Notices
      </Link>
      <header className="tch-head">
        <div>
          <h1>Write a notice</h1>
        </div>
      </header>
      <NoticeForm schoolId={school.id} school={school.name} by={staff.name} classes={classes} />
    </section>
  );
}

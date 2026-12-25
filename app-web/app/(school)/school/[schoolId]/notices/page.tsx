import Link from "next/link";
import { CheckCircle, Plus } from "@phosphor-icons/react/dist/ssr";
import { SentList } from "@/features/notices/components/sent-list";
import { sentNotices } from "@/lib/server/notices/send";
import { requireSchool } from "@/lib/server/schools/access";

export const metadata = { title: "Notices — Mindspark" };

interface Props {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ sent?: string }>;
}

export default async function NoticesPage({ params, searchParams }: Props) {
  const pass = await requireSchool((await params).schoolId, "admin");
  const approved = pass.school.status === "approved";
  const notices = approved ? await sentNotices(pass) : [];
  const write = `/school/${pass.school.id}/notices/new`;
  const { sent } = await searchParams;
  return (
    <section className="page tch sch">
      {sent && notices.length > 0 && (
        <p className="banner banner--success" role="status">
          <CheckCircle size={20} aria-hidden /> Sent. They&apos;ll see it the next time they open Mindspark.
        </p>
      )}
      <header className="tch-head">
        <div>
          <h1>Notices</h1>
          <p>Short news from the school to students, parents or staff. It goes one way: nobody can reply here.</p>
        </div>
        {approved && notices.length > 0 && (
          <Link className="btn btn--primary" href={write}>
            <Plus size={18} weight="bold" aria-hidden /> Write a notice
          </Link>
        )}
      </header>
      {!approved ? (
        <div className="tch-empty">
          <h2>You can send notices after our call</h2>
          <p>We phone the school first, so families know a notice really comes from it.</p>
        </div>
      ) : notices.length === 0 ? (
        <div className="tch-empty">
          <h2>Nothing sent yet</h2>
          <p>A closing date, a parents&apos; meeting, what to bring for an exam. You see it as they will before it goes, and you can take it back.</p>
          <Link className="btn btn--primary" href={write}>
            Write the first one
          </Link>
        </div>
      ) : (
        <SentList schoolId={pass.school.id} notices={notices} />
      )}
    </section>
  );
}

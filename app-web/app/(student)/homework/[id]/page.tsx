import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { ConfirmQuestions } from "@/features/homework/components/confirm-questions";
import { HomeworkDesk } from "@/features/homework/components/homework-desk";
import { homeworkAccess } from "@/lib/server/homework/access";
import { getHomework } from "@/lib/server/homework/store";
import { buildSessionView } from "@/lib/server/homework/view";

export const metadata = { title: "Homework help — Mindspark" };

const SOURCE: Record<string, string> = { photo: "your photo", typed: "what you typed", pdf: "your PDF", docx: "your Word document", txt: "your file", md: "your file" };

export default async function HomeworkSessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const access = await homeworkAccess();
  if (!access.ok) redirect("/onboarding");
  const { id } = await params;
  const { q } = await searchParams;
  const session = /^hw-[a-z0-9-]{4,40}$/.test(id) ? await getHomework(access.profileId, id) : null;
  if (!session) notFound();
  const view = buildSessionView(session, access.profile);

  return (
    <section className="page hw-page">
      <Link href="/homework" className="hw-back">
        <ArrowLeft size={16} aria-hidden /> All homework
      </Link>
      {session.stage === "confirm" ? (
        <>
          <header className="hw-head">
            <p className="hw-head__eyebrow">Step 1 of 2 · Check the questions</p>
            <h1>Is this what your sheet says?</h1>
            <p className="hw-head__lead">
              Mindspark read {session.items.length} question{session.items.length === 1 ? "" : "s"} from {SOURCE[session.source] ?? "your homework"}. Fix anything it
              misread, remove what isn&apos;t a question, then start. You know your sheet best.
            </p>
          </header>
          <ConfirmQuestions sessionId={session.id} initial={session.items.map((i) => ({ label: i.label ?? "", text: i.text }))} readBy={session.readBy} source={session.source} />
        </>
      ) : (
        <HomeworkDesk initial={view} initialItem={q} gamified={access.profile.educationLevel === "secondary"} />
      )}
    </section>
  );
}

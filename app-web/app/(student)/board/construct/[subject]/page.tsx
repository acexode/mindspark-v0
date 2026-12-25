import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { ConstructionsSection } from "@/features/board/components/constructions-section";
import { getConstructionsForSubject } from "@/lib/content/constructions";
import { subjectSuits } from "@/lib/content/curriculum-fit";
import { getSubjects, idSlug } from "@/lib/content/loader";
import { boardAccess } from "@/lib/server/board/access";

export const metadata: Metadata = { title: "Ruler and compasses" };

/** Every construction task of a subject, in teaching order. */
export default async function ConstructionsPage({ params }: { params: Promise<{ subject: string }> }) {
  const access = await boardAccess();
  if (!access.ok) redirect("/onboarding");
  const { subject: slug } = await params;
  const subject = getSubjects().find((s) => idSlug(s.id) === slug && subjectSuits(s, access.profile) && getConstructionsForSubject(s.id).length > 0);
  if (!subject) notFound();
  return (
    <section className="page bd-home">
      <Link className="btn btn--ghost btn--sm bd-home__back" href="/board">
        <ArrowLeft size={16} aria-hidden /> Board
      </Link>
      <ConstructionsSection tasks={getConstructionsForSubject(subject.id)} state={access.profile.constructions} />
    </section>
  );
}

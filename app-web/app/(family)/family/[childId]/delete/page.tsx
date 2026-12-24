import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { DeleteChildForm } from "@/features/family/components/delete-child-form";
import { firstNameOf } from "@/lib/domain/family/words";
import { requireParentOf } from "@/lib/server/adults/access";
import { mayCare, otherAdults } from "@/lib/server/family/care";
import { schoolOf } from "@/lib/server/family/facts";

export const metadata = { title: "Delete an account — Mindspark" };

export default async function DeleteChildPage({ params }: { params: Promise<{ childId: string }> }) {
  const access = await requireParentOf((await params).childId);
  if (!mayCare(access)) notFound();
  const { child, adult } = access;
  const name = firstNameOf(child.profile.preferredName);
  const [school, others] = await Promise.all([schoolOf(child.id), otherAdults(adult, child.id)]);
  return (
    <section className="page fam fam-page">
      <BackLink href={`/family/${child.id}/account`}>{name}&apos;s account</BackLink>
      <header className="fam-head">
        <h1>Delete {name}&apos;s account?</h1>
        <p>This can&apos;t be undone. If they might come back, download their record first, or just unlink yourself.</p>
      </header>
      <section className="fam-section">
        <h2>What goes</h2>
        <p>
          {name}&apos;s log-in, progress, answers, exam practice, homework, notes, boards, tutor chats and class test results{others > 0 && ", and every other adult's link to them"}.
        </p>
        <h2>What stays</h2>
        <p>{school ? `${school.name} keeps ${name}'s name on its class list and its record of what was done there, because those are the school's. Ask the school if you want them removed.` : "Nothing here. Your own account stays as it is."}</p>
      </section>
      <DeleteChildForm childId={child.id} name={name} />
      <Link href={`/family/${child.id}` as Route} className="btn btn--secondary">
        Keep the account
      </Link>
    </section>
  );
}

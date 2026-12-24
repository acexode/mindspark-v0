import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { LinkedParentRow } from "@/features/family/components/linked-parent";
import { ParentCode } from "@/features/family/components/parent-code";
import { SeesList } from "@/features/family/components/sees-list";
import { hasRoom, mayRemoveParent } from "@/lib/domain/family/sight";
import { longDay } from "@/lib/domain/family/words";
import { MAX_GUARDIANS } from "@/lib/domain/schools/types";
import { currentAccount } from "@/lib/server/auth";
import { familyStudent, parentsOf, waitingCodes, type LinkedParent } from "@/lib/server/family/student";
import { privacySettings } from "@/lib/server/privacy/settings";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "Parents and guardians — Mindspark" };

const HOW: Record<LinkedParent["via"], string> = { child: "with your code", school: "with a code from your school", made: "when they made this account" };

/** Who is linked to a student, and how to link someone: always the student's own to open. */
export default async function ParentsPage() {
  if (!schoolsAvailable()) notFound();
  const pass = await familyStudent(await currentAccount());
  if (!pass.ok) return <NoAccount />;
  const { account, profile } = pass;
  const [parents, waiting] = await Promise.all([parentsOf(account.profileId), waitingCodes(account.profileId)]);
  const mayRemove = mayRemoveParent(profile.educationLevel);
  const contact = privacySettings().contact;

  return (
    <section className="page fam fam-student">
      <Link href="/profile" className="fam-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Profile
      </Link>
      <header className="fam-head">
        <h1>Parents and guardians</h1>
        <p>{mayRemove ? "Link a parent if you'd like to. They see only what you choose to share." : "Link a parent or guardian, so they can see how you're doing and help."}</p>
      </header>

      <section className="fam-section">
        <h2>Linked to you</h2>
        {parents.length === 0 ? (
          <p>Nobody yet.</p>
        ) : (
          <ul className="fam-people">
            {parents.map((p) => (
              <LinkedParentRow key={p.id} parent={{ id: p.id, name: p.name, note: `Linked ${HOW[p.via]} on ${longDay(p.linkedAt)}`, shares: mayRemove ? p.shares : null }} />
            ))}
          </ul>
        )}
        {!mayRemove && parents.length > 0 && (
          <p className="fam-section__rest">If someone here shouldn&apos;t be, tell an adult you trust, or your school{contact ? `, or write to us at ${contact}` : ""}. While you&apos;re at school you can&apos;t remove a parent on your own.</p>
        )}
      </section>

      <section className="fam-section">
        <h2>Link a parent</h2>
        {hasRoom(parents.length) ? <ParentCode waiting={waiting.filter((w) => !w.fromSchool).map((w) => w.expiresAt)} /> : <p>{MAX_GUARDIANS} adults are linked to you, which is the most there can be.</p>}
      </section>

      {!mayRemove && <SeesList title="What they can see" />}
    </section>
  );
}

function NoAccount() {
  return (
    <section className="page fam fam-student">
      <header className="fam-head">
        <h1>Parents and guardians</h1>
        <p>You need an account before a parent can be linked to you. What you&apos;ve done so far is kept when you make one.</p>
      </header>
      <Link href="/signup" className="btn btn--primary">
        Create an account
      </Link>
    </section>
  );
}

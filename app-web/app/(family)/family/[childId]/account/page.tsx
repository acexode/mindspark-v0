import Link from "next/link";
import type { Route } from "next";
import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import { AgreementForm } from "@/features/family/components/agreement-form";
import { BackLink } from "@/features/family/components/back-link";
import { NewPassword } from "@/features/family/components/new-password";
import { UnlinkChild } from "@/features/family/components/unlink-child";
import { LEFT_OUT_OF_DOWNLOAD } from "@/lib/domain/family/sees";
import { parentSight } from "@/lib/domain/family/sight";
import { firstNameOf, longDay } from "@/lib/domain/family/words";
import { requireParentOf } from "@/lib/server/adults/access";
import { otherAdults } from "@/lib/server/family/care";
import { consentState } from "@/lib/server/family/view";

export const metadata = { title: "Account — Mindspark" };

export default async function ChildAccountPage({ params }: { params: Promise<{ childId: string }> }) {
  const { child, link, adult } = await requireParentOf((await params).childId);
  const name = firstNameOf(child.profile.preferredName);
  const sight = parentSight(child.profile.educationLevel, link.shares);
  const others = await otherAdults(adult, child.id);
  return (
    <section className="page fam fam-page">
      <BackLink href={`/family/${child.id}`}>{name}</BackLink>
      <header className="fam-head">
        <h1>{name}&apos;s account</h1>
        {!sight.care && <p>{name} is a university student and looks after their own account. You can unlink yourself here.</p>}
      </header>

      {sight.care && (
        <>
          <section className="fam-section">
            <h2>Logging in</h2>
            <p>
              {name} logs in as <b className="fam-id">{child.account.signInName}</b>. If they&apos;ve forgotten their password, make a one-time password for them. Nobody can look up the old one.
            </p>
            <NewPassword childId={child.id} name={name} username={child.account.signInName} />
          </section>

          <section className="fam-section" id="agreement">
            <h2>Your agreement</h2>
            {consentState(link, sight) === "given" && link.consent ? (
              <p>
                You agreed to the <Link href="/privacy">privacy notice</Link> for {name} on {longDay(link.consent.at)}. If it changes, we&apos;ll ask you again. To take your agreement back, delete the account below.
              </p>
            ) : (
              <>
                <p>{link.consent ? "The privacy notice has changed since you last agreed. Please read the new version." : `Please read what Mindspark keeps about ${name}, and who sees it.`}</p>
                <AgreementForm childId={child.id} name={name} />
              </>
            )}
          </section>

          <section className="fam-section">
            <h2>Download {name}&apos;s record</h2>
            <p>A file with their progress, answers, exam practice and class test marks. It opens in Mindspark, to move to another account. To read or print, use the progress report.</p>
            <p>It leaves out {LEFT_OUT_OF_DOWNLOAD}. {name} can download those from their own profile.</p>
            <a href={`/family/${child.id}/download`} className="btn btn--secondary" download>
              <DownloadSimple size={18} aria-hidden /> Download
            </a>
          </section>
        </>
      )}

      <section className="fam-section">
        <h2>Unlink yourself</h2>
        <p>
          You stop seeing {name}&apos;s progress at once. Their account and everything in it stays.
          {sight.care && others === 0 && ` You're the only adult linked, so nobody at home could make them a new password.`}
        </p>
        <UnlinkChild childId={child.id} name={name} made={link.via === "made"} care={sight.care} />
      </section>

      {sight.care && (
        <section className="fam-section">
          <h2>Delete {name}&apos;s account</h2>
          <p>Everything {name} has done here goes for good. The next page says what goes and what stays, and asks for your password.</p>
          <Link href={`/family/${child.id}/delete` as Route} className="btn btn--secondary fam-danger">
            Delete the account
          </Link>
        </section>
      )}
    </section>
  );
}

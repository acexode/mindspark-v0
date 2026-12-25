import { deviceOwner } from "@/lib/server/offline/owner";
import { redirect } from "next/navigation";
import { AgreeForm } from "@/features/privacy/components/agree-form";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { getPrivacyNotice } from "@/lib/content/legal";
import { safeNextPath } from "@/lib/domain/privacy/consent";
import { currentAccount } from "@/lib/server/auth";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { adultRecord } from "@/lib/server/adults/access";
import { mustAgree, parentHasAgreed } from "@/lib/server/family/consent";
import { readProfile } from "@/lib/server/profile/store";

export const metadata = { title: "Before you carry on — Mindspark" };
export const dynamic = "force-dynamic";

/**
 * Asked once of an account that has not agreed to the current privacy notice (accounts made before it existed, or
 * after it changes). Never shown to a guest: guests keep learning without it.
 */
export default async function AgreePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next);
  const account = await currentAccount();
  if (!account) redirect("/login");
  const notice = getPrivacyNotice();
  if (isAdultRole(account.role)) {
    const adult = await adultRecord(account);
    if (adult.consent.noticeVersion >= notice.version) redirect("/start");
    return (
      <PublicFrame homeHref="/privacy">
        <AgreeForm level={account.role === "teacher" ? "teacher" : "adult"} next="/start" name={adult.name} summary={notice.summary} changed={adult.consent.noticeVersion !== ""} />
      </PublicFrame>
    );
  }
  const profile = await readProfile();
  const level = profile?.educationLevel ?? "secondary";
  if (!(await mustAgree(account.profileId, profile))) redirect(next);
  const parentAgreed = level === "secondary" && (await parentHasAgreed(account.profileId));

  return (
    <PublicFrame homeHref="/privacy">
      <AgreeForm level={level} next={next} name={profile?.preferredName ?? ""} summary={notice.summary} changed={Boolean(profile?.consent)} parentAgreed={parentAgreed} deviceOwner={await deviceOwner()} />
    </PublicFrame>
  );
}

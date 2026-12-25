import { isAdultRole } from "@/lib/domain/auth/validation";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { NoticeView } from "@/features/privacy/components/notice-view";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { getPrivacyNotice } from "@/lib/content/legal";
import { fillNotice } from "@/lib/domain/privacy/notice";
import { privacySettings } from "@/lib/server/privacy/settings";
import { currentAccount } from "@/lib/server/auth";
import { readProfile } from "@/lib/server/profile/store";

export const metadata = { title: "Your privacy — Mindspark" };

// The notice states this deployment's settings (region, contact, online models), read when the page is served.
export const dynamic = "force-dynamic";

/**
 * The privacy notice: public, no sign-in needed. Linked from sign-up, log-in and Profile.
 * NEEDS A LEGAL REVIEW BEFORE LAUNCH (content/legal/privacy-notice.json, docs/hosting-checklist.md); not legal advice.
 */
export default async function PrivacyPage() {
  const profile = await readProfile();
  const account = await currentAccount();
  const adult = account !== null && isAdultRole(account.role);
  const back = adult ? { href: "/start", label: "Back to Mindspark" } : profile?.onboarded ? { href: "/home", label: "Back to Mindspark" } : { href: "/signup", label: "Back to sign up" };
  return (
    <PublicFrame
      homeHref={back.href}
      action={
        <Link href={back.href} className="btn btn--ghost btn--sm">
          <ArrowLeft size={16} aria-hidden /> {back.label}
        </Link>
      }
    >
      <NoticeView notice={fillNotice(getPrivacyNotice(), privacySettings())} />
    </PublicFrame>
  );
}

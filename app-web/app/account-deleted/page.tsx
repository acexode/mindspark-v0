import Link from "next/link";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { DeviceCleared } from "@/features/offline/components/device-cleared";
import { PublicFrame } from "@/features/privacy/components/public-frame";

export const metadata = { title: "Your account is deleted — Mindspark" };

/** Where a deletion lands. Says what happened and nothing more: there is no account left to show anything about. */
export default async function AccountDeletedPage({ searchParams }: { searchParams: Promise<{ guest?: string; adult?: string }> }) {
  const { guest: asGuest, adult: asAdult } = await searchParams;
  const guest = asGuest === "1";
  const adult = asAdult === "1";
  return (
    <PublicFrame homeHref="/signup">
      <div className="pv-card pv-done" role="status">
        <span className="pv-card__icon pv-card__icon--done" aria-hidden>
          <CheckCircle size={30} weight="duotone" />
        </span>
        <h1 className="heading-2">{guest ? "Your progress is deleted" : "Your account is deleted"}</h1>
        <p className="text-secondary">
          {guest
            ? "Everything Mindspark kept for this device is gone: your answers, lessons, exam practice and study lab notes."
            : adult
              ? "Your account, your sign-in, and any classes and tests of your own are gone. This can't be undone. A school you worked at keeps its own classes and records, and what students learnt stays in their own accounts."
              : "Your account and everything in it are gone: your answers, lessons, exam practice, study lab notes and your sign-in. This can't be undone."}
        </p>
        {!adult && <p className="text-secondary">If you downloaded your progress first, that file is still yours. You can bring it into a new account at any time.</p>}
        <DeviceCleared />
        <div className="pv-done__actions">
          <Link href="/signup" className="btn btn--primary">
            Create a new account
          </Link>
          <Link href="/privacy" className="btn btn--secondary">
            Read the privacy notice
          </Link>
        </div>
      </div>
    </PublicFrame>
  );
}

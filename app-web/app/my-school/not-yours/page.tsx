import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap } from "@phosphor-icons/react/dist/ssr";
import { logOut } from "@/features/auth/server/actions";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { landingFor } from "@/lib/server/adults/landing";
import { currentAccount } from "@/lib/server/auth";

export const metadata = { title: "A student's code — Mindspark" };
export const dynamic = "force-dynamic";

/** A teacher or parent who opened a student's code, often on a shared phone. The code is kept for whoever logs in next. */
export default async function NotYoursPage() {
  const account = await currentAccount();
  if (!account || !isAdultRole(account.role)) redirect("/my-school/join");
  return (
    <PublicFrame homeHref="/start">
      <div className="pv-card pv-agree">
        <span className="pv-card__icon" aria-hidden>
          <GraduationCap size={28} weight="duotone" />
        </span>
        <h1 className="heading-2">This code is for a student</h1>
        <p className="text-secondary">
          You&apos;re logged in as {account.name}, and this code joins a student to their class. If it&apos;s your child&apos;s, log out and let them log in: the code is kept for an hour. The code for you is on the other part of the slip.
        </p>
        <form action={logOut}>
          <button type="submit" className="btn btn--primary btn--lg btn--block">
            Log out
          </button>
        </form>
        <Link className="btn btn--ghost btn--sm pv-agree__out" href={await landingFor(account)}>
          Stay logged in
        </Link>
      </div>
    </PublicFrame>
  );
}

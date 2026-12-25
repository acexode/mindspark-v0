import { redirect } from "next/navigation";
import { LockKey } from "@phosphor-icons/react/dist/ssr";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { logOut } from "@/features/auth/server/actions";
import { LeaveForm } from "@/features/offline/components/leave-form";
import { deviceOwner } from "@/lib/server/offline/owner";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { currentAccount } from "@/lib/server/auth";

export const metadata = { title: "Choose your password — Mindspark" };
export const dynamic = "force-dynamic";

/** The first stop for anyone whose password was chosen by somebody else. Nothing else opens until they have their own. */
export default async function NewPasswordPage() {
  const account = await currentAccount();
  if (!account) redirect("/login");
  if (!account.temporaryPassword) redirect("/");
  return (
    <PublicFrame homeHref="/new-password">
      <div className="pv-card pv-agree">
        <span className="pv-card__icon" aria-hidden>
          <LockKey size={28} weight="duotone" />
        </span>
        <h1 className="heading-2">Choose your own password</h1>
        <p className="text-secondary">
          The password you just used was made for you, so someone else may have seen it. Choose one only you know. You&apos;ll log in as <b>{account.signInName}</b>.
        </p>
        <NewPasswordForm signInName={account.signInName} />
        <LeaveForm action={logOut} owner={await deviceOwner()} className="pv-agree__out">
          <button type="submit" className="btn btn--ghost btn--sm">
            Not now, log out
          </button>
        </LeaveForm>
      </div>
    </PublicFrame>
  );
}

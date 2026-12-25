import { landingFor } from "@/lib/server/adults/landing";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/features/auth/components/auth-panel";
import { needsSettingUp } from "@/lib/server/hub/access";
import { currentAccount } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/** Sign up and log in share one split layout: the brand panel on one side, the form on the other. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await needsSettingUp()) redirect("/server/set-up");
  // Someone already logged in has no business here; go to their app. A guest may still want to create an account.
  const account = await currentAccount();
  if (account) redirect(await landingFor(account));

  return (
    <div className="auth-split">
      <AuthPanel />
      <main className="auth-main">{children}</main>
    </div>
  );
}

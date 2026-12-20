import { redirect } from "next/navigation";
import { AuthPanel } from "@/features/auth/components/auth-panel";
import { accountForProfile } from "@/lib/server/accounts/store";
import { currentSessionId } from "@/lib/server/profile/store";

export const dynamic = "force-dynamic";

/** Sign up and log in share one split layout: the brand panel on one side, the form on the other. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // Someone already logged in has no business here; go to their app. A guest may still want to create an account.
  const sessionId = await currentSessionId();
  if (sessionId && (await accountForProfile(sessionId))) redirect("/home");

  return (
    <div className="auth-split">
      <AuthPanel />
      <main className="auth-main">{children}</main>
    </div>
  );
}

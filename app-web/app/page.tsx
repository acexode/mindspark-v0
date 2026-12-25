import { isAdultRole } from "@/lib/domain/auth/validation";
import { landingFor } from "@/lib/server/adults/landing";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/server/auth";
import { needsSettingUp } from "@/lib/server/hub/access";
import { readProfile } from "@/lib/server/profile/store";

export default async function RootPage() {
  if (await needsSettingUp()) redirect("/server/set-up");
  const account = await currentAccount();
  if (account && isAdultRole(account.role)) redirect(await landingFor(account));
  if (account?.temporaryPassword) redirect("/new-password");
  const profile = await readProfile();
  // No profile yet means a new visitor: they start at sign-up. A half-finished sign-up resumes at onboarding.
  redirect(profile?.onboarded ? "/home" : profile ? "/onboarding" : "/signup");
}

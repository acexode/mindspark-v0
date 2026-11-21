import { redirect } from "next/navigation";
import { readProfile } from "@/lib/server/profile/store";

export default async function RootPage() {
  const profile = await readProfile();
  // No profile yet means a new visitor: they start at sign-up. A half-finished sign-up resumes at onboarding.
  redirect(profile?.onboarded ? "/home" : profile ? "/onboarding" : "/signup");
}

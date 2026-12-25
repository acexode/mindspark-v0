import { deviceOwner } from "@/lib/server/offline/owner";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { landingFor } from "@/lib/server/adults/landing";
import { redirect } from "next/navigation";
import { igcseReadyWords } from "@/lib/content/igcse";
import { getProgrammes, getSubjects } from "@/lib/content/loader";
import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard";
import { toSelectableSubjects } from "@/features/onboarding/lib/selectable-subjects";
import { readProfile } from "@/lib/server/profile/store";
import { invitePath } from "@/lib/domain/invites/invite";
import { keptInvite } from "@/lib/server/invites/keep";
import { currentAccount } from "@/lib/server/auth";

export const metadata = { title: "Set up your learning — Mindspark" };

// Programmes and courses come from content.db, which can be restored after `next build`.
// Without this the page is prerendered at build time and goes stale.
export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ guest?: string }> }) {
  const { guest } = await searchParams;
  const account = await currentAccount();
  if (account && isAdultRole(account.role)) redirect(await landingFor(account));
  if (account?.temporaryPassword) redirect("/new-password");
  const profile = await readProfile();

  // A brand-new visitor signs up first. Continuing as a guest is an explicit choice from the log-in page.
  if (!profile && guest !== "1") redirect("/signup");

  const invite = await keptInvite();
  const subjects = toSelectableSubjects(getSubjects());
  const programmes = getProgrammes();

  return (
    <OnboardingWizard
      deviceOwner={await deviceOwner()}
      subjects={subjects}
      programmes={programmes}
      startAt={invite ? invitePath(invite) : "/home"}
      igcseReady={igcseReadyWords()}
      initial={{
        name: profile?.preferredName ?? "",
        level: profile?.educationLevel ?? "secondary",
        isGuest: !profile,
        // Bringing a progress file needs an account, so the offer is made only to signed-in students.
        signedIn: Boolean(account),
      }}
    />
  );
}

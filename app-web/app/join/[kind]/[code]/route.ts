import { isAdultRole } from "@/lib/domain/auth/validation";
import { landingFor } from "@/lib/server/adults/landing";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getPrivacyNotice } from "@/lib/content/legal";
import { confirmPath, isForAdults, readInvite } from "@/lib/domain/invites/invite";
import { needsConsent } from "@/lib/domain/privacy/consent";
import { currentAccount } from "@/lib/server/auth";
import { dropInvite, keepInvite } from "@/lib/server/invites/keep";
import { readProfile } from "@/lib/server/profile/store";

export const dynamic = "force-dynamic";

/**
 * Where a joining link or QR code lands. It joins nothing: it leads to the page that says whose class or which room it
 * is, and asks. Someone who has to sign in, sign up or finish setting up first has the code kept for them until then.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string; code: string }> }) {
  const { kind, code } = await params;
  const invite = readInvite(kind, code);
  if (!invite) redirect("/");
  if (isForAdults(invite)) {
    // Its page is open to anyone: it says who sent it, and offers an account or the log-in page.
    await keepInvite(invite);
    // Someone on that page who has an account already: logging in brings them back to it.
    redirect(request.nextUrl.searchParams.get("to") === "login" && !(await currentAccount()) ? "/login" : confirmPath(invite));
  }
  const account = await currentAccount();
  if (account && isAdultRole(account.role)) {
    if (invite.kind !== "school") redirect(await landingFor(account));
    // Often a parent's phone: say so, and keep the code for the student who logs in next.
    await keepInvite(invite);
    redirect("/my-school/not-yours");
  }
  if (account?.temporaryPassword) redirect("/new-password");

  const profile = await readProfile();
  const agreed = !account || !needsConsent(profile?.consent, profile?.educationLevel ?? "secondary", getPrivacyNotice().version);
  if (profile?.onboarded && agreed && (account || invite.kind === "room")) {
    await dropInvite();
    redirect(confirmPath(invite));
  }
  await keepInvite(invite);
  const to = request.nextUrl.searchParams.get("to");
  if (!account && (to === "login" || to === "signup")) redirect(`/${to}`);
  // A guest is told why a class needs an account; everyone else goes on with whatever they had left to do.
  if (profile?.onboarded) redirect(agreed ? confirmPath(invite) : "/privacy/agree?next=/home");
  // A school's code on a slip is for a student who already has an account, so they log in rather than make another.
  redirect(profile ? "/onboarding" : invite.kind === "school" ? "/login" : "/signup");
}

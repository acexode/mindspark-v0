import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getPrivacyNotice } from "@/lib/content/legal";
import { confirmPath, readInvite } from "@/lib/domain/invites/invite";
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
  const account = await currentAccount();
  if (account?.role === "teacher") redirect("/teach");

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
  redirect(profile ? "/onboarding" : "/signup");
}

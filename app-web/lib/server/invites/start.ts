import "server-only";
import { confirmPath, isForAdults } from "@/lib/domain/invites/invite";
import { dropInvite, keptInvite } from "./keep";

/** Where someone who is all set goes next: the class or room they were invited to, once, or Home. Server Actions only. */
export async function startingPage(): Promise<string> {
  const invite = await keptInvite();
  if (!invite || isForAdults(invite)) return "/home";
  await dropInvite();
  return confirmPath(invite);
}

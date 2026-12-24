import "server-only";
import { packInvite, unpackInvite, type Invite } from "@/lib/domain/invites/invite";
import { deleteCookie, profileCookieOptions, readCookie, setCookie } from "@/lib/server/auth/cookies";

/** An invitation someone opened before they were signed in. Holds the code only, and only for an hour. */
const COOKIE = "mindspark-invite";
const HOUR = 60 * 60;

export async function keepInvite(invite: Invite): Promise<void> {
  await setCookie(COOKIE, packInvite(invite), { ...(await profileCookieOptions()), maxAge: HOUR });
}

export async function keptInvite(): Promise<Invite | null> {
  return unpackInvite(await readCookie(COOKIE));
}

/** Server Actions and Route Handlers only, like the two around it. */
export async function dropInvite(): Promise<void> {
  if (await readCookie(COOKIE)) await deleteCookie(COOKIE);
}

import { cookies, headers } from "next/headers";
import { renewalDue } from "@/lib/domain/auth/session";

/**
 * The cookie that holds a profile id. A guest's browser holds its own profile id here. In file mode it also marks a
 * logged-in local account (the account points at the same profile id), as it always has; in database mode a signed-in
 * student has a Better Auth session cookie instead, and this one is cleared.
 */
export const PROFILE_COOKIE = "mindspark-session";
/** When the profile cookie was last set (ms since 1970), so it can be renewed at half-life. Holds nothing secret. */
export const PROFILE_COOKIE_SET_AT = "mindspark-session-at";

const YEAR = 60 * 60 * 24 * 365;

export interface CookieOptions {
  httpOnly: boolean;
  sameSite: "lax" | "strict" | "none";
  secure: boolean;
  path: string;
  maxAge?: number;
}

/** True when the browser reached us over https (directly or through a proxy), so cookies can be marked Secure. */
export async function requestIsHttps(): Promise<boolean> {
  try {
    const h = await headers();
    const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
    return proto === "https" || (process.env.MINDSPARK_PUBLIC_URL ?? "").startsWith("https://");
  } catch {
    return (process.env.MINDSPARK_PUBLIC_URL ?? "").startsWith("https://");
  }
}

export async function profileCookieOptions(): Promise<CookieOptions> {
  return { httpOnly: true, sameSite: "lax", secure: await requestIsHttps(), path: "/", maxAge: YEAR };
}

export async function readCookie(name: string): Promise<string | null> {
  return (await cookies()).get(name)?.value ?? null;
}

export async function setCookie(name: string, value: string, options: CookieOptions): Promise<void> {
  (await cookies()).set(name, value, options);
}

export async function deleteCookie(name: string): Promise<void> {
  (await cookies()).delete(name);
}

export async function readProfileCookie(): Promise<string | null> {
  return readCookie(PROFILE_COOKIE);
}

export async function setProfileCookie(profileId: string, now = Date.now()): Promise<void> {
  const options = await profileCookieOptions();
  await setCookie(PROFILE_COOKIE, profileId, options);
  await setCookie(PROFILE_COOKIE_SET_AT, String(now), options);
}

export async function clearProfileCookie(): Promise<void> {
  await deleteCookie(PROFILE_COOKIE);
  await deleteCookie(PROFILE_COOKIE_SET_AT);
}

/**
 * Sliding profile cookie (a guest's, or a file-mode account's): re-sent for a full year once it is past half of it.
 * A cookie from before the set-at cookie existed counts as due. Server Actions and Route Handlers only.
 */
export async function renewProfileCookieIfDue(now = Date.now()): Promise<boolean> {
  const profileId = await readProfileCookie();
  if (!profileId) return false;
  const setAt = await readCookie(PROFILE_COOKIE_SET_AT);
  if (!renewalDue(setAt === null ? null : Number(setAt), YEAR * 1000, now)) return false;
  await setProfileCookie(profileId, now);
  return true;
}

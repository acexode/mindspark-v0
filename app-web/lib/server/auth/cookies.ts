import { cookies, headers } from "next/headers";

/**
 * The cookie that holds a profile id. A guest's browser holds its own profile id here. In file mode it also marks a
 * logged-in local account (the account points at the same profile id), as it always has; in database mode a signed-in
 * student has a Better Auth session cookie instead, and this one is cleared.
 */
export const PROFILE_COOKIE = "mindspark-session";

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

export async function setProfileCookie(profileId: string): Promise<void> {
  await setCookie(PROFILE_COOKIE, profileId, await profileCookieOptions());
}

export async function clearProfileCookie(): Promise<void> {
  await deleteCookie(PROFILE_COOKIE);
}

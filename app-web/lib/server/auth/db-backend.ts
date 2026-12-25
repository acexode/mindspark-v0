import { and, eq, inArray, ne } from "drizzle-orm";
import { cache } from "react";
import { parseSetCookieHeader } from "better-auth/cookies";
import { readRole, type AccountRole, type SignInKind } from "@/lib/domain/auth/validation";
import { getDb } from "@/lib/server/db/client";
import { isUniqueViolation } from "@/lib/server/db/errors";
import { authAccounts, authSessions, authUsers, authVerifications } from "@/lib/server/db/schema";
import { AUTH_BASE_PATH, AUTH_BASE_URL, authCallContext, NO_EMAIL_DOMAIN } from "./better-auth";
import { clearProfileCookie, deleteCookie, readCookie, requestIsHttps, setCookie } from "./cookies";
import { getAuth } from "./instance";
import { DUMMY_HASH, hashPassword, needsRehash, verifyPassword } from "./password";
import { clientRequest } from "./request-context";
import type { AccountSummary, AuthBackend, SignInOutcome, SignUpOutcome } from "./types";

/**
 * Database mode: Better Auth, with users, sessions and rate-limit counters in our own Postgres (PGlite or Neon).
 * Sign-up, sign-in and sign-out go through Better Auth's request handler in-process (see better-auth.ts for why);
 * reading the current session is a direct lookup.
 */
type UserRow = typeof authUsers.$inferSelect;

function summary(user: Pick<UserRow, "profileId" | "name" | "email" | "username" | "role" | "temporaryPassword" | "createdAt">): AccountSummary {
  const kind: SignInKind = user.username ? "username" : "email";
  return {
    profileId: user.profileId,
    name: user.name,
    kind,
    signInName: kind === "username" ? (user.username ?? "") : user.email,
    role: readRole(user.role),
    temporaryPassword: user.temporaryPassword,
    createdAt: new Date(user.createdAt).toISOString(),
  };
}

async function sessionCookieName(): Promise<string> {
  return (await (await getAuth()).$context).authCookies.sessionToken.name;
}

/** One lookup per token per request (React's cache is per request on the server). */
const sessionFor = cache(async (cookieName: string, token: string): Promise<AccountSummary | null> => {
  const auth = await getAuth();
  // Reads never extend the session: a Server Component cannot set the cookie, and extending the row without it would
  // leave the browser's cookie to expire first. renewSession() does both, where cookies can be set.
  const result = await auth.api.getSession({
    headers: new Headers({ cookie: `${cookieName}=${encodeURIComponent(token)}` }),
    query: { disableRefresh: true },
  });
  const user = result?.user as (Partial<UserRow> & { createdAt: Date | string }) | undefined;
  if (!user?.profileId || !user.name || !user.email) return null;
  return summary({ profileId: user.profileId, name: user.name, email: user.email, username: user.username ?? null, role: user.role ?? "student", temporaryPassword: user.temporaryPassword ?? false, createdAt: new Date(user.createdAt) });
});

/** Copies the cookies Better Auth set onto our own response. Returns how many were set or cleared. */
async function copySetCookies(headers: Headers): Promise<number> {
  const secure = await requestIsHttps();
  let count = 0;
  for (const header of headers.getSetCookie()) {
    for (const [name, attributes] of parseSetCookieHeader(header)) {
      count += 1;
      const expired = attributes["max-age"] === 0 || attributes.value === "";
      if (expired) {
        await deleteCookie(name);
        continue;
      }
      await setCookie(name, attributes.value, {
        httpOnly: attributes.httponly ?? true,
        sameSite: attributes.samesite ?? "lax",
        secure: secure || Boolean(attributes.secure),
        path: attributes.path ?? "/",
        maxAge: attributes["max-age"],
      });
    }
  }
  return count;
}

interface CallResult {
  status: number;
  body: { code?: string; message?: string } | null;
}

/** Calls a Better Auth endpoint as the browser would, then copies any cookies it set onto our response. */
async function callAuth(endpoint: string, body: unknown, context: { profileId?: string; role?: AccountRole } = {}): Promise<CallResult> {
  const auth = await getAuth();
  const client = await clientRequest();
  const headers = new Headers({ "content-type": "application/json", "x-forwarded-for": client.ip });
  if (client.origin) headers.set("origin", client.origin);
  if (client.userAgent) headers.set("user-agent", client.userAgent);
  if (client.cookieHeader) headers.set("cookie", client.cookieHeader);
  if (client.secFetchSite) headers.set("sec-fetch-site", client.secFetchSite);

  const request = new Request(`${AUTH_BASE_URL}${AUTH_BASE_PATH}${endpoint}`, { method: "POST", headers, body: JSON.stringify(body) });
  const response = await authCallContext.run({ profileId: context.profileId, role: context.role, expectedOrigin: client.expectedOrigin }, () => auth.handler(request));

  await copySetCookies(response.headers);
  const text = await response.text();
  let parsed: CallResult["body"] = null;
  try {
    parsed = text ? (JSON.parse(text) as CallResult["body"]) : null;
  } catch {
    parsed = null;
  }
  return { status: response.status, body: parsed };
}

/** After a good sign-in: an older, cheaper password hash is replaced while the password is at hand. */
async function upgradePasswordHash(userId: string, password: string): Promise<void> {
  const db = await getDb();
  const where = and(eq(authAccounts.userId, userId), eq(authAccounts.providerId, "credential"));
  const [row] = await db.select({ password: authAccounts.password }).from(authAccounts).where(where).limit(1);
  if (!row?.password || !needsRehash(row.password)) return;
  await db.update(authAccounts).set({ password: await hashPassword(password), updatedAt: new Date() }).where(where);
}

const TAKEN = new Set(["USERNAME_IS_ALREADY_TAKEN", "USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"]);

export function createDbAuthBackend(): AuthBackend {
  const findUser = async (where: ReturnType<typeof eq>) => {
    const [row] = await (await getDb()).select().from(authUsers).where(where).limit(1);
    return row ?? null;
  };

  return {
    signedInAccount: async () => {
      const name = await sessionCookieName();
      const token = await readCookie(name);
      return token ? sessionFor(name, token) : null;
    },
    accountForProfile: async (profileId) => {
      const row = await findUser(eq(authUsers.profileId, profileId));
      return row ? summary(row) : null;
    },
    accountsForProfiles: async (ids) => {
      const rows = ids.length === 0 ? [] : await (await getDb()).select().from(authUsers).where(inArray(authUsers.profileId, [...ids]));
      return new Map(rows.map((row) => [row.profileId, summary(row)]));
    },
    isTaken: async (kind, identifier) =>
      Boolean(await findUser(kind === "username" ? eq(authUsers.username, identifier) : eq(authUsers.email, identifier))),
    signUp: async ({ kind, identifier, name, password, profileId, role }): Promise<SignUpOutcome> => {
      const email = kind === "email" ? identifier : `u-${crypto.randomUUID()}@${NO_EMAIL_DOMAIN}`;
      const body = kind === "username" ? { name, email, password, username: identifier } : { name, email, password };
      const result = await callAuth("/sign-up/email", body, { profileId, role });
      if (result.status === 200) {
        await clearProfileCookie(); // the session now says which profile this is; a guest cookie is no longer needed
        return { ok: true };
      }
      if (result.status === 429) return { ok: false, reason: "rate-limited" };
      if (result.body?.code && TAKEN.has(result.body.code)) return { ok: false, reason: "taken" };
      return { ok: false, reason: "refused" };
    },
    signIn: async (kind, identifier, password): Promise<SignInOutcome> => {
      const result =
        kind === "username"
          ? await callAuth("/sign-in/username", { username: identifier, password })
          : await callAuth("/sign-in/email", { email: identifier, password });
      if (result.status === 429) return { ok: false, reason: "rate-limited" };
      if (result.status === 401 || result.status === 422) return { ok: false, reason: "mismatch" };
      if (result.status !== 200) return { ok: false, reason: "refused" };
      const account = await (kind === "username"
        ? findUser(eq(authUsers.username, identifier))
        : findUser(eq(authUsers.email, identifier)));
      if (!account) return { ok: false, reason: "refused" };
      await upgradePasswordHash(account.id, password);
      await clearProfileCookie();
      return { ok: true, profileId: account.profileId };
    },
    // Written straight to the tables: Better Auth's own sign-up would sign this browser in as the new person.
    createFor: async ({ kind, identifier, name, password, profileId, role = "student", temporary = true }) => {
      const userId = crypto.randomUUID();
      const hash = await hashPassword(password);
      try {
        await (await getDb()).transaction(async (tx) => {
          await tx.insert(authUsers).values({
            id: userId,
            name,
            email: kind === "email" ? identifier : `u-${userId}@${NO_EMAIL_DOMAIN}`,
            username: kind === "username" ? identifier : null,
            displayUsername: kind === "username" ? identifier : null,
            profileId,
            role,
            temporaryPassword: temporary,
          });
          await tx.insert(authAccounts).values({ id: crypto.randomUUID(), accountId: userId, providerId: "credential", userId, password: hash });
        });
        return { ok: true };
      } catch (error) {
        if (isUniqueViolation(error)) return { ok: false, reason: "taken" };
        throw error;
      }
    },
    setPassword: async (profileId, password, { temporary }) => {
      const hash = await hashPassword(password);
      // The cookie holds "token.signature"; the row holds the token.
      const mine = temporary ? undefined : (await readCookie(await sessionCookieName()))?.split(".")[0];
      return (await getDb()).transaction(async (tx) => {
        const [user] = await tx.update(authUsers).set({ temporaryPassword: temporary, updatedAt: new Date() }).where(eq(authUsers.profileId, profileId)).returning({ id: authUsers.id });
        if (!user) return false;
        await tx.update(authAccounts).set({ password: hash, updatedAt: new Date() }).where(and(eq(authAccounts.userId, user.id), eq(authAccounts.providerId, "credential")));
        await tx.delete(authSessions).where(mine ? and(eq(authSessions.userId, user.id), ne(authSessions.token, mine)) : eq(authSessions.userId, user.id));
        return true;
      });
    },
    renewSession: async () => {
      const name = await sessionCookieName();
      const token = await readCookie(name);
      if (!token) return false;
      // Better Auth extends the row and re-sends the cookie once the session is SESSION_RENEW_AFTER_DAYS old
      // (better-auth.ts: updateAge); otherwise it sets nothing.
      const { headers } = await (await getAuth()).api.getSession({
        headers: new Headers({ cookie: `${name}=${encodeURIComponent(token)}` }),
        returnHeaders: true,
      });
      return (await copySetCookies(headers)) > 0;
    },
    checkPassword: async (profileId, password) => {
      const [row] = await (await getDb())
        .select({ password: authAccounts.password })
        .from(authAccounts)
        .innerJoin(authUsers, eq(authUsers.id, authAccounts.userId))
        .where(and(eq(authUsers.profileId, profileId), eq(authAccounts.providerId, "credential")))
        .limit(1);
      // Always hash, so "no such account" takes as long as a wrong password.
      const ok = await verifyPassword(password, row?.password ?? DUMMY_HASH);
      return Boolean(row?.password) && ok;
    },
    deleteAccount: async (profileId) => {
      const db = await getDb();
      await db.transaction(async (tx) => {
        const users = await tx.delete(authUsers).where(eq(authUsers.profileId, profileId)).returning({ email: authUsers.email });
        // Credentials and sessions go with the user (ON DELETE CASCADE). Verification rows are keyed by address; none are
        // made today (no email is ever sent), but any there would name the student.
        for (const user of users) await tx.delete(authVerifications).where(eq(authVerifications.identifier, user.email));
      });
    },
    signOut: async () => {
      const name = await sessionCookieName();
      if (await readCookie(name)) await callAuth("/sign-out", {});
      // Whatever Better Auth answered, this browser forgets the session.
      await deleteCookie(name);
    },
  };
}

import { accountForProfile, checkLogin, checkProfilePassword, createAccount, findAccount, removeAccount, setPassword, type Account } from "@/lib/server/accounts/store";
import { clearProfileCookie, readProfileCookie, renewProfileCookieIfDue, setProfileCookie } from "./cookies";
import type { AccountSummary, AuthBackend } from "./types";

/**
 * File mode (local development and, until the installer exists, a single laptop): local accounts in
 * `.dev-data/accounts.json`, and the profile cookie is the session, exactly as before Better Auth. Not a security
 * boundary for a hosted deployment; database mode is.
 */
function summary(account: Account): AccountSummary {
  const kind = account.username ? "username" : "email";
  return {
    profileId: account.profileId,
    name: account.name,
    kind,
    signInName: (kind === "username" ? account.username : account.email) ?? "",
    role: account.role ?? "student",
    temporaryPassword: account.temporaryPassword ?? false,
    createdAt: account.createdAt,
  };
}

export function createFileAuthBackend(): AuthBackend {
  const forProfile = async (profileId: string) => {
    const account = await accountForProfile(profileId);
    return account ? summary(account) : null;
  };

  return {
    signedInAccount: async () => {
      const profileId = await readProfileCookie();
      return profileId ? forProfile(profileId) : null;
    },
    accountForProfile: forProfile,
    accountsForProfiles: async (ids) => new Map((await Promise.all(ids.map(forProfile))).flatMap((a) => (a ? [[a.profileId, a] as const] : []))),
    isTaken: async (kind, identifier) => Boolean(await findAccount(kind, identifier)),
    signUp: async ({ kind, identifier, name, password, profileId, role }) => {
      const created = await createAccount({ kind, identifier, name, password, profileId, role });
      if (!created.ok) return { ok: false, reason: "taken" };
      await setProfileCookie(profileId);
      return { ok: true };
    },
    signIn: async (kind, identifier, password) => {
      const account = await checkLogin(kind, identifier, password);
      if (!account) return { ok: false, reason: "mismatch" };
      await setProfileCookie(account.profileId);
      return { ok: true, profileId: account.profileId };
    },
    signOut: async () => {
      await clearProfileCookie();
    },
    createFor: async ({ temporary = true, ...account }) => {
      const made = await createAccount({ ...account, temporaryPassword: temporary });
      return made.ok ? { ok: true } : { ok: false, reason: "taken" };
    },
    // The cookie is the session here, so other browsers can't be signed out; schools and parents need the database.
    setPassword: (profileId, password, { temporary }) => setPassword(profileId, password, temporary),
    checkPassword: checkProfilePassword,
    // The profile cookie is the session here, so there are no sessions to end: the action clears this browser's.
    deleteAccount: removeAccount,
    // The profile cookie is the session here (a year, renewed at half-life).
    renewSession: () => renewProfileCookieIfDue(),
  };
}

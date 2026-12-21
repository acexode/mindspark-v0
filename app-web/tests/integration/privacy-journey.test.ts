// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestCookies, testRequest } from "@/tests/helpers/cookie-jar";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

/**
 * Consent and deletion through the real server actions, in both store modes: sign-up records agreement to the notice,
 * an older account is sent to the notice once after logging in, and "Delete my account" needs the box and the password
 * before it deletes everything and signs the browser out.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
class Redirect extends Error {
  constructor(readonly url: string) {
    super(`redirect to ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.setConfig({ testTimeout: 60_000 });

const { signUp, logIn } = await import("@/features/auth/server/actions");
const { agreeToNotice, deleteMyAccount } = await import("@/features/privacy/server/actions");
const { readProfile, readProfileById, updateProfile } = await import("@/lib/server/profile/store");
const { currentAccount } = await import("@/lib/server/auth");
const { storesHolding } = await import("@/lib/server/erasure");
const { getPrivacyNotice } = await import("@/lib/content/legal");

async function submit(action: (state: object, data: FormData) => Promise<unknown>, fields: Record<string, string>): Promise<string> {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  try {
    return `stayed: ${JSON.stringify(await action({}, data))}`;
  } catch (error) {
    if (error instanceof Redirect) return error.url;
    throw error;
  }
}

let ip = 0;
const suffix = () => Math.random().toString(36).slice(2, 7);
const PASSWORD = "groundnut soup 4";

describe.each(STORE_MODES)("privacy (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(() => {
    clearTestCookies();
    testRequest.headers.set("x-forwarded-for", `198.18.0.${++ip}`);
  });

  it("a secondary sign-up needs the guardian box, and records the notice version it agreed to", async () => {
    const username = `ada.${suffix()}`;
    const fields = { level: "secondary", name: "Ada", username, password: PASSWORD, terms: "on" };
    expect(await submit(signUp, fields)).toContain("A parent or guardian needs to know");
    expect(await submit(signUp, { ...fields, guardian: "on" })).toBe("/onboarding");
    expect((await readProfile())?.consent).toMatchObject({ noticeVersion: getPrivacyNotice().version, guardianAware: true, via: "signup" });
  });

  it("an account without a current agreement is asked once after logging in", async () => {
    const email = `obi.${suffix()}@example.com`;
    expect(await submit(signUp, { level: "undergraduate", name: "Obi", email, password: PASSWORD, terms: "on" })).toBe("/onboarding");
    await updateProfile((p) => ({ ...p, onboarded: true, consent: undefined })); // an account from before the notice

    clearTestCookies();
    expect(await submit(logIn, { method: "email", identifier: email, password: PASSWORD })).toBe("/privacy/agree?next=/home");
    expect(await submit(agreeToNotice, { next: "/home" })).toContain("tick the box");
    expect(await submit(agreeToNotice, { next: "https://elsewhere.example", notice: "on" })).toBe("/home");
    expect((await readProfile())?.consent).toMatchObject({ via: "interstitial", guardianAware: false });

    clearTestCookies();
    expect(await submit(logIn, { method: "email", identifier: email, password: PASSWORD })).toBe("/home");
  });

  it("deletes an account only with the box ticked and the right password, then everything is gone", async () => {
    const username = `femi.${suffix()}`;
    expect(await submit(signUp, { level: "secondary", name: "Femi", username, password: PASSWORD, terms: "on", guardian: "on" })).toBe("/onboarding");
    const profileId = (await currentAccount())?.profileId as string;
    await updateProfile((p) => ({ ...p, onboarded: true, xp: 300 }));

    expect(await submit(deleteMyAccount, { password: PASSWORD })).toContain("can't be undone");
    expect(await submit(deleteMyAccount, { understand: "on", password: "not the password" })).toContain("Nothing has been deleted");
    expect(await readProfileById(profileId)).toMatchObject({ xp: 300 });

    expect(await submit(deleteMyAccount, { understand: "on", password: PASSWORD })).toBe("/account-deleted");
    expect(await currentAccount()).toBeNull();
    expect(await readProfile()).toBeNull();
    expect(await storesHolding(profileId)).toEqual([]);
    expect(await submit(logIn, { method: "username", identifier: username, password: PASSWORD })).toContain("don't match");
  });

  it("deletes a guest's progress with the box alone", async () => {
    await updateProfile((p) => ({ ...p, preferredName: "Guest", onboarded: true }));
    expect(await submit(deleteMyAccount, { understand: "on" })).toBe("/account-deleted?guest=1");
    expect(await readProfile()).toBeNull();
  });
});

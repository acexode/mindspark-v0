// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestCookies, testRequest } from "@/tests/helpers/cookie-jar";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

/**
 * The whole way in, through the real server actions and stores, in both store modes:
 * sign up → onboarding → the app → log out → log in, for a secondary student (username) and a university student
 * (email), plus a guest whose progress is adopted by a later sign-up.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/content/generation-requests", () => ({ requestGenerationIfNeeded: () => {} }));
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

const { signUp, logIn, logOut } = await import("@/features/auth/server/actions");
const { saveOnboarding } = await import("@/features/learning/server/actions");
const { readProfile, updateProfile } = await import("@/lib/server/profile/store");
const { currentAccount } = await import("@/lib/server/auth");

/** Runs an action that should redirect, and returns where it went (or the error state it returned instead). */
async function submit(action: (state: object, data: FormData) => Promise<unknown>, fields: Record<string, string>): Promise<string> {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  try {
    const state = await action({}, data);
    return `stayed: ${JSON.stringify(state)}`;
  } catch (error) {
    if (error instanceof Redirect) return error.url;
    throw error;
  }
}

async function logOutAndFollow(): Promise<string> {
  try {
    await logOut();
    return "stayed";
  } catch (error) {
    if (error instanceof Redirect) return error.url;
    throw error;
  }
}

let ip = 0;
// Real scrypt at the production cost on every sign-up and log-in, plus a cold content index in the first test: under a
// busy full suite that has taken over 9 seconds. The cost stays real; the time allowed is raised for this file only.
vi.setConfig({ testTimeout: 30_000 });

const suffix = () => Math.random().toString(36).slice(2, 7);

describe.each(STORE_MODES)("sign-up, onboarding, log out and log in (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(() => {
    clearTestCookies();
    testRequest.headers.set("x-forwarded-for", `198.51.100.${++ip}`);
  });

  it("a secondary student with a username", async () => {
    const username = `kemi.${suffix()}`;
    expect(await submit(signUp, { level: "secondary", name: "Kemi", username, password: "my goat eats yam", terms: "on", guardian: "on" })).toBe("/onboarding");
    expect(await currentAccount()).toMatchObject({ kind: "username", signInName: username });
    expect((await readProfile())?.educationLevel).toBe("secondary");

    const saved = await saveOnboarding({
      preferredName: "Kemi",
      ageBand: "14-16",
      educationLevel: "secondary",
      classLevel: "SS2",
      examTargets: ["WAEC"],
      selectedSubjectIds: ["sec.mathematics"],
      goal: "school",
    });
    expect(saved.ok).toBe(true);
    await updateProfile((p) => ({ ...p, xp: 25 })); // some work in the app
    expect(await readProfile()).toMatchObject({ onboarded: true, xp: 25, classLevel: "SS2" });

    expect(await logOutAndFollow()).toBe("/login");
    expect(await readProfile()).toBeNull();

    expect(await submit(logIn, { method: "username", identifier: username, password: "wrong password" })).toContain("don't match");
    expect(await submit(logIn, { method: "username", identifier: username.toUpperCase(), password: "my goat eats yam" })).toBe("/home");
    expect(await readProfile()).toMatchObject({ preferredName: "Kemi", xp: 25, onboarded: true });
  });

  it("a university student with an email", async () => {
    const email = `ife.${suffix()}@example.com`;
    expect(await submit(signUp, { level: "undergraduate", name: "Ife", email, password: "lecture notes 22", terms: "on" })).toBe("/onboarding");
    expect(await readProfile()).toMatchObject({ educationLevel: "undergraduate", classLevel: "Year1" });
    await updateProfile((p) => ({ ...p, onboarded: true }));

    expect(await logOutAndFollow()).toBe("/login");
    expect(await submit(logIn, { method: "email", identifier: email, password: "lecture notes 22" })).toBe("/home");
    expect(await currentAccount()).toMatchObject({ kind: "email", signInName: email });
  });

  it("a guest's progress is kept when they sign up, and the taken username is refused kindly", async () => {
    await updateProfile((p) => ({ ...p, preferredName: "Guest", xp: 40, onboarded: true }));
    const username = `tolu.${suffix()}`;
    expect(await submit(signUp, { level: "secondary", name: "Tolu", username, password: "rainy season 7", terms: "on", guardian: "on" })).toBe("/home");
    expect(await readProfile()).toMatchObject({ preferredName: "Tolu", xp: 40 });

    clearTestCookies();
    const again = await submit(signUp, { level: "secondary", name: "Other", username, password: "rainy season 8", terms: "on", guardian: "on" });
    expect(again).toContain("That username is taken");
  });

  it("explains what is wrong without echoing the password", async () => {
    const result = await submit(signUp, { level: "secondary", name: "Sam", username: "s", password: "password123", terms: "" });
    expect(result).toContain("3 to 30");
    expect(result).toContain("too easy to guess");
    expect(result).not.toContain("password123");
  });
});

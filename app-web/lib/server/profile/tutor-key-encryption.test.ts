// @vitest-environment node
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestCookies, testCookies } from "@/tests/helpers/cookie-jar";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { SECRET_KEY_ENV } from "@/lib/server/secrets/secret-key";
import { createDbTutorKeyRepo, createFileTutorKeyRepo } from "./tutor-key-repo";
import * as keys from "./tutor-key-store";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies };
});

const SESSION = "mindspark-session";
const KEY = "sk-test-0123456789-not-a-real-key";

describe.each(STORE_MODES)("tutor keys are encrypted at rest (%s)", (mode) => {
  useStoreMode(mode);
  const raw = () => (mode === "file" ? createFileTutorKeyRepo(fileDataDir) : createDbTutorKeyRepo(getDb));
  let profileId = "";
  let savedEnv: string | undefined;

  beforeEach(() => {
    clearTestCookies();
    profileId = newProfileId();
    testCookies.set(SESSION, profileId);
    savedEnv = process.env[SECRET_KEY_ENV];
    delete process.env[SECRET_KEY_ENV];
  });
  afterEach(() => {
    if (savedEnv === undefined) delete process.env[SECRET_KEY_ENV];
    else process.env[SECRET_KEY_ENV] = savedEnv;
  });

  it("stores only ciphertext, reads back the key, and makes a local secret file when none is set", async () => {
    expect(await keys.setTutorKey(KEY)).toBe(true);
    const stored = await raw().get(profileId);
    expect(stored?.startsWith("enc:v1:")).toBe(true);
    expect(stored).not.toContain("sk-test");
    if (mode === "file") expect(readFileSync(path.join(fileDataDir(), "tutor-keys.json"), "utf-8")).not.toContain(KEY);
    expect(existsSync(path.join(fileDataDir(), "secret-key"))).toBe(true);
    expect(await keys.getTutorKey()).toBe(KEY);
  });

  it("still reads a key saved in plain text before, and encrypts it then", async () => {
    await raw().set(profileId, KEY);
    expect(await keys.getTutorKey()).toBe(KEY);
    expect((await raw().get(profileId))?.startsWith("enc:v1:")).toBe(true);
    expect(await keys.getTutorKey()).toBe(KEY);
  });

  it("uses MINDSPARK_SECRET_KEY when set; a key sealed under another secret reads as none, and nothing is logged", async () => {
    const logged: unknown[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(...args)),
    );
    try {
      await keys.setTutorKey(KEY); // sealed with the generated local secret
      process.env[SECRET_KEY_ENV] = "a-hosted-secret-of-at-least-thirty-two-characters";
      expect(await keys.getTutorKey()).toBeNull();
      await keys.setTutorKey(KEY);
      expect(await keys.getTutorKey()).toBe(KEY);
      expect(JSON.stringify(logged)).not.toContain("sk-test");
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it("refuses a secret that is too short", async () => {
    process.env[SECRET_KEY_ENV] = "short";
    await expect(keys.setTutorKey(KEY)).rejects.toThrow(/at least 32/);
  });

  it("a key copied to another profile's row does not open there", async () => {
    await keys.setTutorKey(KEY);
    const sealed = (await raw().get(profileId)) ?? "";
    const other = newProfileId();
    await raw().set(other, sealed);
    testCookies.set(SESSION, other);
    expect(await keys.getTutorKey()).toBeNull();
  });

  it("starts from a fresh local secret if the file is lost (old keys then read as none)", async () => {
    await keys.setTutorKey(KEY);
    rmSync(path.join(fileDataDir(), "secret-key"));
    expect(await keys.getTutorKey()).toBeNull();
  });
});

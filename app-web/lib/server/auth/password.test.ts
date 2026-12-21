// @vitest-environment node
import { describe, expect, it } from "vitest";
import { legacyHash } from "@/tests/helpers/legacy-hash";
import { DUMMY_HASH, hashPassword, needsRehash, SCRYPT_PARAMS, verifyPassword } from "./password";

describe("password hashing", () => {
  it("stores the scrypt parameters with the hash and verifies it", async () => {
    const stored = await hashPassword("chalk and cheese");
    expect(stored).toMatch(new RegExp(`^scrypt:${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}:[0-9a-f]{32}:[0-9a-f]{128}$`));
    expect(await verifyPassword("chalk and cheese", stored)).toBe(true);
    expect(await verifyPassword("chalk and cheesE", stored)).toBe(false);
    expect(needsRehash(stored)).toBe(false);
  });

  it("uses one of OWASP's equivalent scrypt settings, at 32 MiB per hash", () => {
    const owasp = ["131072:8:1", "65536:8:2", "32768:8:3", "16384:8:5", "8192:8:10"];
    expect(owasp).toContain(`${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}`);
    expect(128 * SCRYPT_PARAMS.N * SCRYPT_PARAMS.r).toBe(32 * 1024 * 1024);
  });

  it("still verifies the old salt:hash format, and asks for it to be re-hashed", async () => {
    const old = legacyHash("old but good");
    expect(await verifyPassword("old but good", old)).toBe(true);
    expect(await verifyPassword("old but bad", old)).toBe(false);
    expect(needsRehash(old)).toBe(true);
  });

  it("verifies a hash made with other parameters, and asks for a re-hash", async () => {
    const cheap = await hashPassword("pencil", { N: 2 ** 12, r: 8, p: 1 });
    expect(cheap.startsWith("scrypt:4096:8:1:")).toBe(true);
    expect(await verifyPassword("pencil", cheap)).toBe(true);
    expect(needsRehash(cheap)).toBe(true);
  });

  it("refuses malformed hashes and parameters that would exhaust the server", async () => {
    for (const bad of ["", "nothex:zz", "scrypt:3000:8:1:00:00", `scrypt:${2 ** 24}:8:1:00:00`, "scrypt:16384:8:1:00", "a:b:c"]) {
      expect(await verifyPassword("anything", bad)).toBe(false);
      expect(needsRehash(bad)).toBe(false);
    }
  });

  it("the dummy hash costs a full check and matches nothing", async () => {
    expect(DUMMY_HASH.startsWith(`scrypt:${SCRYPT_PARAMS.N}:`)).toBe(true);
    expect(await verifyPassword("", DUMMY_HASH)).toBe(false);
  });
});

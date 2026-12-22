import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isSealed, seal, unseal } from "./sealed";

const key = randomBytes(32);

describe("sealed secrets (AES-256-GCM)", () => {
  it("round-trips, and never contains the plaintext", () => {
    const sealed = seal("sk-test-not-a-real-key", "profile-1", key);
    expect(isSealed(sealed)).toBe(true);
    expect(sealed).not.toContain("sk-test");
    expect(unseal(sealed, "profile-1", key)).toBe("sk-test-not-a-real-key");
  });

  it("uses a fresh nonce each time", () => {
    expect(seal("same", "p", key)).not.toBe(seal("same", "p", key));
  });

  it("refuses another key, another context, or a tampered value", () => {
    const sealed = seal("sk-test-not-a-real-key", "profile-1", key);
    expect(unseal(sealed, "profile-1", randomBytes(32))).toBeNull();
    expect(unseal(sealed, "profile-2", key)).toBeNull();
    // The character that is replaced decides what replaces it: writing the same one back would tamper with nothing.
    const flipped = sealed.slice(0, -2) + (sealed.at(-2) === "A" ? "B" : "A") + sealed.slice(-1);
    expect(unseal(flipped, "profile-1", key)).toBeNull();
    expect(unseal("enc:v1:nonsense", "profile-1", key)).toBeNull();
    expect(unseal("sk-plain", "profile-1", key)).toBeNull();
  });
});

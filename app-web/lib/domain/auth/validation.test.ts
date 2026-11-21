import { describe, expect, it } from "vitest";
import { normaliseEmail, passwordStrength, validateSignUp } from "./validation";

const valid = { name: "Ada", email: "ada@example.com", password: "correct horse 9", level: "secondary", terms: true };

describe("validateSignUp", () => {
  it("accepts a complete, valid sign-up", () => {
    expect(validateSignUp(valid)).toEqual({});
  });

  it("reports each problem against its own field", () => {
    const errors = validateSignUp({ name: "A", email: "nope", password: "short", level: "", terms: false });
    expect(Object.keys(errors).sort()).toEqual(["email", "level", "name", "password", "terms"]);
  });

  it("treats email case and spacing as the same address", () => {
    expect(normaliseEmail("  Ada@Example.COM ")).toBe("ada@example.com");
    expect(validateSignUp({ ...valid, email: "  Ada@Example.COM " })).toEqual({});
  });
});

describe("passwordStrength", () => {
  it("rises with length and variety, and is 0 only when empty", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc")).toBe(1);
    expect(passwordStrength("abcdefgh")).toBeGreaterThanOrEqual(1);
    expect(passwordStrength("Correct-Horse-Battery9")).toBe(4);
  });
});

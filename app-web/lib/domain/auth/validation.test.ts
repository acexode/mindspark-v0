import { describe, expect, it } from "vitest";
import { isCommonPassword } from "./common-passwords";
import { normaliseEmail, passwordError, passwordStrength, signInKindOf, usernameError, validateSignUp } from "./validation";

const university = { name: "Ada", email: "ada@example.com", password: "correct horse 9", level: "undergraduate", terms: true };
const secondary = { name: "Bayo", username: "bayo.ade", password: "my goat eats yam", level: "secondary", terms: true, guardian: true };

describe("validateSignUp", () => {
  it("accepts a university student with an email and a secondary student with a username", () => {
    expect(validateSignUp(university)).toEqual({});
    expect(validateSignUp(secondary)).toEqual({});
  });

  it("asks secondary students for a username, not an email", () => {
    expect(validateSignUp({ ...secondary, username: "" })).toHaveProperty("username");
    expect(validateSignUp({ ...secondary, username: "", email: "x@example.com" })).not.toHaveProperty("email");
  });

  it("asks university students for an email, not a username", () => {
    expect(validateSignUp({ ...university, email: "nope" })).toHaveProperty("email");
    expect(validateSignUp({ ...university, username: "" })).not.toHaveProperty("username");
  });

  it("asks a secondary student (treated as under 18) to confirm a parent or guardian knows; not a university student", () => {
    expect(validateSignUp({ ...secondary, guardian: false })).toHaveProperty("guardian");
    expect(validateSignUp({ ...university, guardian: false })).toEqual({});
    expect(validateSignUp({ ...university, terms: false })).toHaveProperty("terms");
  });

  it("reports each problem against its own field", () => {
    const errors = validateSignUp({ name: "A", email: "nope", password: "short", level: "undergraduate", terms: false });
    expect(Object.keys(errors).sort()).toEqual(["email", "name", "password", "terms"]);
    expect(validateSignUp({ name: "Ada", password: "correct horse", level: "", terms: true })).toHaveProperty("level");
  });

  it("treats email case and spacing as the same address, and refuses our placeholder domain", () => {
    expect(normaliseEmail("  Ada@Example.COM ")).toBe("ada@example.com");
    expect(validateSignUp({ ...university, email: "  Ada@Example.COM " })).toEqual({});
    expect(validateSignUp({ ...university, email: "u-1@no-email.mindspark.invalid" })).toHaveProperty("email");
  });
});

describe("usernames", () => {
  it("allows letters, numbers, dots and underscores, 3 to 30 long", () => {
    expect(usernameError("Ada.Obi_2")).toBeUndefined();
    expect(usernameError("ab")).toMatch(/3 to 30/);
    expect(usernameError("a".repeat(31))).toMatch(/3 to 30/);
    expect(usernameError("ada obi")).toMatch(/No spaces/);
    expect(usernameError("ada@school")).toBeDefined();
  });

  it("an @ in the log-in field means an email", () => {
    expect(signInKindOf("ada@example.com")).toBe("email");
    expect(signInKindOf("bayo.ade")).toBe("username");
  });
});

describe("passwords", () => {
  it("needs only length, and refuses the most common passwords and the username itself", () => {
    expect(passwordError("all lowercase words")).toBeUndefined();
    expect(passwordError("short")).toMatch(/at least 8/);
    expect(passwordError("x".repeat(129))).toMatch(/at most/);
    expect(isCommonPassword("Password123")).toBe(true);
    expect(passwordError("Password123")).toMatch(/too easy/);
    expect(passwordError("bayo.ade1", "Bayo.Ade1")).toMatch(/username/);
  });

  it("strength rises with length and variety, and is 0 only when empty", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc")).toBe(1);
    expect(passwordStrength("abcdefgh")).toBeGreaterThanOrEqual(1);
    expect(passwordStrength("Correct-Horse-Battery9")).toBe(4);
  });
});

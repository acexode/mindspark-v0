import { describe, expect, it } from "vitest";
import { decideSmokeTarget, NOT_PRODUCTION_FLAG } from "./smoke-guard";

const neon = (role: string, database: string) => `postgresql://${role}:secret@ep-cool-river-123456-pooler.eu-central-1.aws.neon.tech/${database}?sslmode=require`;

describe("decideSmokeTarget", () => {
  it("uses a fresh PGlite folder when there is no DATABASE_URL", () => {
    expect(decideSmokeTarget(undefined, [])).toEqual({ ok: true, target: { driver: "pglite" } });
    expect(decideSmokeTarget("  ", [])).toEqual({ ok: true, target: { driver: "pglite" } });
  });

  it.each([
    ["mindspark_smoke", "app"],
    ["mindspark-staging", "app"],
    ["neondb", "ci_runner"],
    ["test", "app"],
  ])("runs on a database (%s) or role (%s) named for testing", (database, role) => {
    expect(decideSmokeTarget(neon(role, database), [])).toMatchObject({ ok: true, target: { driver: "postgres", database, role } });
  });

  it.each([
    ["neondb", "app", /Can't tell/],
    ["mindspark", "app", /Can't tell/],
    ["mindspark_prod", "app", /looks like production/],
    ["mindspark_test", "main", /looks like production/],
    // A label inside a longer word is not a label: "contest" is not "test", "devices" is not "dev".
    ["contest", "devices", /Can't tell/],
  ])("refuses %s as %s without the flag", (database, role, reason) => {
    const decision = decideSmokeTarget(neon(role, database), []);
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reason).toMatch(reason);
  });

  it("runs anywhere with the explicit flag, and never prints the password", () => {
    expect(decideSmokeTarget(neon("app", "neondb"), [NOT_PRODUCTION_FLAG])).toMatchObject({ ok: true });
    const refused = decideSmokeTarget(neon("app", "neondb"), []);
    expect(JSON.stringify(refused)).not.toContain("secret");
  });

  it("refuses a value that is not a URL", () => {
    expect(decideSmokeTarget("not a url", [])).toMatchObject({ ok: false });
  });
});

import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { countrySchema } from "@/lib/content/country-schema";
import { getCountries, getCountry, HOME_COUNTRY, openCountries } from "@/lib/content/countries";

/**
 * Mindspark will be sold in other countries (docs/schools-design.md §12). Everything about schools and parents that differs
 * between them is in content/countries; these checks fail when code for schools or parents writes it down itself.
 */
const ROOT = process.cwd();
/** Where schools and parents live. Add a new folder of theirs here. */
const PLACES = ["lib/domain/schools", "lib/domain/adults", "lib/domain/family", "lib/domain/school-lists", "lib/domain/school-results", "lib/domain/school-days", "lib/domain/school-cards", "lib/server/school-cards", "lib/domain/notices", "lib/server/school-results", "lib/server/school-days", "lib/server/notices", "features/school-results", "features/school-cards", "features/school-days", "features/notices", "app/(teacher)/teach/results", "lib/server/school-lists", "features/school-lists", "app/(student)/my-school", "app/my-school", "app/(student)/profile/who-can-see", "app/(teacher)/teach/school", "lib/server/schools", "lib/server/adults", "lib/server/family", "features/schools", "features/family", "features/owner", "app/(school)", "app/(family)", "app/(owner)"];
const NIGERIAN = /\bJSS ?[123]?\b|\bSS ?[123]\b|₦|\bnaira\b|\bNGN\b|Africa\/Lagos|\+234|\bNigeria|["'`>](?:State|Session|First term|Second term|Third term)["'`<]/;

function files(): string[] {
  const there = PLACES.filter((p) => existsSync(path.join(ROOT, p)));
  return execSync(`find ${there.map((p) => `"${p}"`).join(" ")} -type f \\( -name "*.ts" -o -name "*.tsx" \\)`, { cwd: ROOT, encoding: "utf-8" })
    .split("\n")
    .filter((f) => f && !f.includes(".test."));
}
/** Comments may give an example; only code counts. */
const codeOnly = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

describe("countries are data", () => {
  it("has a valid file for each, one home, and no two with the same code or place in the list", () => {
    const all = getCountries();
    expect(getCountry(undefined).code).toBe(HOME_COUNTRY);
    expect(openCountries().map((c) => c.code)).toEqual([HOME_COUNTRY]); // another opens when it has lessons for its classes
    expect(new Set(all.map((c) => c.code)).size).toBe(all.length);
    expect(new Set(all.map((c) => c.order)).size).toBe(all.length);
  });

  it("refuses a class level there are no lessons for", () => {
    const broken = { ...getCountry("NG"), classes: [{ id: "Form 9", name: "Form 9", level: "secondary" }] };
    expect(countrySchema.safeParse(broken).success).toBe(false);
  });

  it("finds nothing of Nigeria's own in the code for schools and parents", () => {
    const found = files().flatMap((file) => {
      const hit = codeOnly(readFileSync(path.join(ROOT, file), "utf-8")).match(NIGERIAN);
      return hit ? [`${file}: ${hit[0]}`] : [];
    });
    expect(found).toEqual([]);
  });
});

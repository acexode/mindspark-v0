import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = path.join(dir, name);
    if (statSync(path.join(ROOT, rel)).isDirectory()) return sourceFiles(rel);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [rel] : [];
  });
}

/**
 * A profile change must be read, changed and written inside the profile's lock (`updateProfile`), or two requests from
 * one student at once (two tabs, an answer and a ping) lose one change. `writeProfile` writes a whole profile read
 * earlier, so app code may not call it. Creating a profile (`writeProfileById` at sign-up) and an import into an
 * account checked empty under a lock are the only whole-profile writes.
 */
describe("profile writes go through updateProfile", () => {
  it("no page, feature or server module calls writeProfile", () => {
    const offenders = ["app", "components", "features", "lib"]
      .flatMap(sourceFiles)
      .filter((file) => !file.replaceAll("\\", "/").endsWith("lib/server/profile/store.ts"))
      .filter((file) => /\bwriteProfile\(/.test(readFileSync(path.join(ROOT, file), "utf-8")));
    expect(offenders).toEqual([]);
  });
});

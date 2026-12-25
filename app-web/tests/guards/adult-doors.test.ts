import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Every page, action and route for a school, a parent or the owner starts by asking who is there. A layout guards nothing under it. */
const ROOT = process.cwd();
const list = (dirs: string[], names: string) => {
  const there = dirs.filter((d) => existsSync(path.join(ROOT, d)));
  if (there.length === 0) return [];
  return execSync(`find ${there.map((d) => `"${d}"`).join(" ")} -type f \\( ${names} \\)`, { cwd: ROOT, encoding: "utf-8" }).split("\n").filter((f) => f && !f.includes(".test."));
};
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf-8");

describe("the front doors of schools and parents", () => {
  it.each([
    ["app/(school)", /require(School|List|Adult)\(|schoolAccess\(/],
    ["app/(family)", /require(ParentOf|Adult)\(|parentAccess\(/],
    ["app/(owner)", /requireOwner\(|ownerAccess\(/],
    ["app/(server)/server", /requireServer\(|needsSettingUp\(/],
  ])("every page and route in %s checks who is asking", (dir, door) => {
    const open = list([dir], '-name "page.tsx" -o -name "route.ts" -o -name "layout.tsx"').filter((file) => !door.test(read(file)));
    expect(open).toEqual([]);
  });

  it("every exported action does too", () => {
    const doors = /listAccess\(|sheetAccess\(|registerAccess\(|changing\(|studentAccess\(|schoolAccess\(|parentAccess\(|ownerAccess\(|adultAccess\(|currentAccount\(|classStudentAccess\(|currentProfileId\(|serverAccess\(|serverAdmin\(|onThisComputer\(/;
    const open = list(["features/schools/server", "features/school-lists/server", "features/family/server", "features/school-results/server", "features/school-cards/server", "features/school-days/server", "features/notices/server", "features/owner/server", "features/school-server/server"], '-name "*actions.ts"').flatMap((file) =>
      read(file)
        .split(/^export async function /m)
        .slice(1)
        .filter((body) => !doors.test(body))
        .map((body) => `${file}: ${body.slice(0, body.indexOf("("))}`),
    );
    expect(open).toEqual([]);
  });

  it("only the front door makes a school's repository", () => {
    const allowed = ["lib/server/schools/access.ts", "lib/server/schools/repo.ts"];
    const others = list(["app", "features"], '-name "*.ts" -o -name "*.tsx"').filter((file) => /\bforSchool\(/.test(read(file)) && !allowed.includes(file));
    expect(others).toEqual([]);
  });

  it("asks isAdultRole, not for the role by name, so an adult is never taken for a student", () => {
    const allowed = ["lib/server/classes/access.ts", "lib/server/adults/landing.ts", "lib/domain/auth/validation.ts"];
    const others = list(["app", "features", "lib/server", "components"], '-name "*.ts" -o -name "*.tsx"').filter((file) => /role\s*[!=]==\s*"(teacher|adult)"/.test(read(file)) && !allowed.includes(file));
    // The agreement a teacher from before schools is shown is worded for them.
    expect(others.filter((f) => f !== "app/privacy/agree/page.tsx")).toEqual([]);
  });
});

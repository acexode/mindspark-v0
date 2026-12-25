import { describe, expect, it } from "vitest";
import { activeGroupId, flatNav, isGroup, navFor } from "./navigation";

const FULL = { utme: true, ssce: true, drafting: true };

describe("navigation", () => {
  it("keeps the rail short for the student with the most pages", () => {
    expect(navFor("secondary", FULL).length).toBeLessThanOrEqual(9);
    expect(navFor("undergraduate", FULL).length).toBeLessThanOrEqual(9);
  });

  it("still reaches every page, each once", () => {
    const hrefs = flatNav(navFor("secondary", FULL)).map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect([...hrefs].sort()).toEqual(
      ["/home", "/utme", "/ssce", "/planner", "/library", "/practice", "/quiz", "/mistakes", "/challenges", "/classes", "/arena", "/tutor", "/homework", "/board", "/skills", "/viva", "/results", "/progress", "/profile"].sort(),
    );
    const ug = flatNav(navFor("undergraduate", FULL)).map((i) => i.href);
    for (const href of ["/study-lab", "/gpa", "/drafting", "/planner", "/viva", "/mistakes", "/board"]) expect(ug).toContain(href);
  });

  it("leaves out a group with nothing in it, and drafting unless enrolled", () => {
    expect(navFor("secondary").filter(isGroup).map((g) => g.id)).not.toContain("exams");
    expect(navFor("secondary", { ssce: true }).filter(isGroup).map((g) => g.id)).toContain("exams");
    expect(flatNav(navFor("undergraduate")).map((i) => i.href)).not.toContain("/drafting");
  });

  it("gives an IGCSE student one exam page and never a Nigerian one", () => {
    const hrefs = flatNav(navFor("secondary", { ...FULL, igcse: true })).map((i) => i.href);
    expect(hrefs).toContain("/igcse");
    for (const href of ["/utme", "/ssce", "/challenges"]) expect(hrefs).not.toContain(href);
    expect(navFor("secondary", { ...FULL, igcse: true }).length).toBeLessThanOrEqual(9);
  });

  it("finds the group of the page being viewed, deep links included", () => {
    const nav = navFor("secondary", FULL);
    expect(activeGroupId(nav, "/quiz/mathematics/timed")).toBe("practise");
    expect(activeGroupId(nav, "/utme")).toBe("exams");
    expect(activeGroupId(nav, "/home")).toBeNull();
  });
});

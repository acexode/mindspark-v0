import { describe, expect, it } from "vitest";
import { filterPalette, flattenGroups, paletteTag, parseSlashCommand, scoreEntry, slashQuery, tutorPalette } from "./palette";
import { getSkill } from "./catalogue";

describe("tutor palette", () => {
  it("offers the dialogue skills, and lesson skills only when they are ready for the unit", () => {
    const bare = tutorPalette("sss").map((e) => e.skill.id);
    expect(bare).toEqual(expect.arrayContaining(["socrates", "analogy", "hint", "check-work"]));
    expect(bare).not.toContain("sticky-notes");

    const withNotes = tutorPalette("sss", [{ id: "sticky-notes", href: "/learn/a/b/c/skills/sticky-notes" }]);
    const sticky = withNotes.find((e) => e.skill.id === "sticky-notes");
    expect(sticky).toMatchObject({ action: "open", href: "/learn/a/b/c/skills/sticky-notes" });
  });

  it("never offers planned skills", () => {
    for (const entry of tutorPalette("ug")) expect(entry.skill.status).toBe("available");
  });

  it("ranks an exact command above a prefix, and a prefix above a word in the name", () => {
    const socrates = getSkill("socrates")!;
    const hint = getSkill("hint")!;
    expect(scoreEntry(socrates, "socrates").score).toBeGreaterThan(scoreEntry(socrates, "soc").score);
    expect(scoreEntry(socrates, "soc").score).toBeGreaterThan(scoreEntry(socrates, "ask").score);
    expect(scoreEntry(hint, "zzz").score).toBe(0);
  });

  it("matches aliases and shows the alias that matched", () => {
    const groups = filterPalette(tutorPalette("sss"), "askm");
    expect(flattenGroups(groups)[0]).toMatchObject({ matched: "/askme" });
    expect(flattenGroups(filterPalette(tutorPalette("sss"), "check-w"))[0].skill.id).toBe("check-work");
  });

  it("groups by category, conversation skills first, when nothing is typed", () => {
    const groups = filterPalette(tutorPalette("sss", [{ id: "sticky-notes", href: "/x" }]), "");
    expect(groups.map((g) => g.category)).toEqual(["understand", "maths-science", "revise"]);
    expect(flattenGroups(groups)).toHaveLength(5);
  });

  it("needs two letters before matching inside a word", () => {
    const ids = flattenGroups(filterPalette(tutorPalette("sss"), "s")).map((m) => m.skill.id);
    expect(ids).toEqual(["socrates"]);
  });

  it("puts the group with the best match first while typing", () => {
    expect(filterPalette(tutorPalette("sss"), "hi")[0].category).toBe("maths-science");
  });

  it("opens only while a bare command is being typed", () => {
    expect(slashQuery("/")).toBe("");
    expect(slashQuery("/Soc")).toBe("soc");
    expect(slashQuery("/socrates ")).toBeNull();
    expect(slashQuery("why /")).toBeNull();
    expect(slashQuery("1/2")).toBeNull();
  });

  it("reads a typed command and the message after it", () => {
    expect(parseSlashCommand("/socrates why is the sum negative?")).toMatchObject({ skill: { id: "socrates" }, rest: "why is the sum negative?" });
    expect(parseSlashCommand("/check")?.skill.id).toBe("check-work");
    expect(parseSlashCommand("/notaskill hi")).toBeNull();
    expect(parseSlashCommand("x/2 = 4")).toBeNull();
  });

  it("tags skills that need internet or work offline", () => {
    const entries = tutorPalette("sss", [{ id: "sticky-notes", href: "/x" }]);
    expect(paletteTag(entries.find((e) => e.skill.id === "analogy")!)).toEqual({ label: "Needs internet", tone: "online" });
    expect(paletteTag(entries.find((e) => e.skill.id === "socrates")!)).toEqual({ label: "Simpler offline", tone: "partial" });
    expect(paletteTag(entries.find((e) => e.skill.id === "sticky-notes")!)).toEqual({ label: "Offline", tone: "offline" });
  });
});

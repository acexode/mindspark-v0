import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SKILLS, SKILL_CATEGORIES, findSkillByCommand, getSkill } from "@/lib/domain/skills/catalogue";
import { RENDERER_KINDS } from "@/lib/domain/skills/types";
import { PREPARED_OUTPUT_KINDS } from "@/lib/content/skills-schema";
import { hasSkillIcon } from "@/features/skills/components/skill-icon";
import { RENDERER_VIEWS, rendererKey } from "@/features/skills/renderers";

/**
 * The skills registry is behaviour, so these rules guard it the way the content
 * guards protect content: one name per skill, a real renderer behind every
 * available skill, and mastery only from reviewed bank questions.
 */
describe("skills registry", () => {
  it("has one definition file per skill", () => {
    const files = readdirSync(path.join(process.cwd(), "lib/domain/skills/catalogue")).filter((f) => f.endsWith(".ts") && f !== "index.ts" && !f.includes(".test."));
    expect(files.length).toBe(SKILLS.length);
  });

  it("gives every skill a unique id", () => {
    const ids = SKILLS.map((skill) => skill.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never lets two skills answer to the same command or alias", () => {
    const names = SKILLS.flatMap((skill) => [skill.command, ...skill.aliases]);
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
    expect(duplicates).toEqual([]);
    for (const name of names) expect(name).toMatch(/^\/[a-z]+(?:-[a-z]+)*$/);
  });

  it("resolves every command and alias back to its own skill", () => {
    for (const skill of SKILLS) {
      for (const name of [skill.command, ...skill.aliases]) expect(findSkillByCommand(name)?.id).toBe(skill.id);
    }
  });

  it("uses kebab-case ids that are safe in URLs and file names", () => {
    for (const skill of SKILLS) expect(skill.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("uses known renderers, categories and icons", () => {
    const categories = new Set(SKILL_CATEGORIES.map((c) => c.id));
    for (const skill of SKILLS) {
      expect(RENDERER_KINDS).toContain(skill.renderer);
      expect(categories.has(skill.category)).toBe(true);
      expect(hasSkillIcon(skill.icon), `${skill.id} icon ${skill.icon}`).toBe(true);
      expect(skill.levels.length).toBeGreaterThan(0);
      expect(skill.inputs.length).toBeGreaterThan(0);
    }
  });

  it("has a renderer view built for every available skill", () => {
    for (const skill of SKILLS.filter((s) => s.status === "available")) {
      expect(RENDERER_VIEWS as readonly string[], `${skill.id} needs ${rendererKey(skill)}`).toContain(rendererKey(skill));
    }
  });

  it("only lets quiz skills on the deterministic engine affect mastery", () => {
    for (const skill of SKILLS.filter((s) => s.affectsMastery)) {
      expect(skill.renderer, skill.id).toBe("quiz");
      expect(skill.engine, skill.id).toBe("deterministic");
    }
  });

  it("gives every available prepared skill a content schema", () => {
    for (const skill of SKILLS.filter((s) => s.status === "available" && (s.engine === "prepared" || s.engine === "hybrid"))) {
      expect(PREPARED_OUTPUT_KINDS as readonly string[], skill.id).toContain(skill.renderer);
    }
  });

  it("ships handwritten notes and sticky notes first", () => {
    expect(getSkill("handwritten")?.status).toBe("available");
    expect(getSkill("sticky-notes")?.status).toBe("available");
  });
});

describe("dialogue skills", () => {
  const dialogue = SKILLS.filter((s) => s.renderer === "dialogue" && s.status === "available");

  it("gives every available dialogue skill its tutor spec, beside its definition", () => {
    expect(dialogue.length).toBeGreaterThan(0);
    for (const skill of dialogue) {
      expect(skill.dialogue, skill.id).toBeDefined();
      expect(skill.dialogue!.opener.length, skill.id).toBeGreaterThan(10);
      expect(skill.dialogue!.placeholder.length, skill.id).toBeGreaterThan(3);
    }
  });

  it("versions every dialogue prompt", () => {
    for (const skill of dialogue) expect(skill.promptVersion, skill.id).toMatch(new RegExp(`^${skill.id}-v\\d+$`));
  });

  it("only gives a tutor spec to dialogue skills", () => {
    for (const skill of SKILLS.filter((s) => s.dialogue)) expect(skill.renderer, skill.id).toBe("dialogue");
  });

  it("never lets a dialogue skill affect mastery", () => {
    for (const skill of SKILLS.filter((s) => s.renderer === "dialogue")) expect(skill.affectsMastery, skill.id).toBe(false);
  });

  it("keeps Socrates from ever giving the answer", () => {
    const rule = getSkill("socrates")?.dialogue?.rule ?? "";
    expect(rule).toMatch(/NEVER state the answer/);
    expect(rule).toMatch(/ONE short question/);
  });

  it("answers to the commands the tutor palette documents", () => {
    for (const command of ["/socrates", "/hint", "/check-work", "/checkwork", "/analogy"]) {
      expect(findSkillByCommand(command)?.renderer, command).toBe("dialogue");
    }
  });
});

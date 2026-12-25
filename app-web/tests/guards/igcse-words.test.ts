import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { getSubject, getSubjects } from "@/lib/content/loader";
import { filterSubjectsForClass } from "@/lib/content/class-visibility";
import { igcseReadyWords } from "@/lib/content/igcse";
import { classLevelName } from "@/lib/domain/classes/labels";
import { notesSystem } from "@/lib/domain/board/notes";
import { SKILLS } from "@/lib/domain/skills/catalogue";
import { dialogueSkill, toTutorSkill } from "@/lib/domain/skills/dialogue";
import { selectionNotesSystem } from "@/lib/domain/skills/selection-notes";
import { examLabel, examTargetsOf, IGCSE_YEARS_HINT } from "@/lib/domain/student/curriculum";
import { flatNav, navFor } from "@/lib/domain/student/navigation";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { audienceFor } from "@/lib/domain/teach-back/spec";
import { chipsFor } from "@/lib/domain/tutor/chips";
import { buildSystemPrompt } from "@/lib/domain/tutor/prompt";
import { kindsFor } from "@/lib/domain/viva/kinds";
import { followUpSystem, planSystem, reportSystem } from "@/lib/domain/viva/prompts";
import { buildSkillsLibrary } from "@/features/skills/server/library";
import { levelEntries } from "@/lib/server/homework/catalogue";

vi.mock("server-only", () => ({}));

/** What an IGCSE student must never be shown, and a model writing to one must never be told. */
const FORBIDDEN = /\b(WAEC|NECO|JAMB|UTME|SSCE|NERDC|JSS ?[1-3]?|SS ?[1-3])\b|₦|\bnaira\b|\bnaija\b|\bNigerian?\b/i;
const found = (text: string) => FORBIDDEN.exec(text)?.[0] ?? null;

const student: StudentProfile = { ...DEFAULT_STUDENT_PROFILE, preferredName: "Sam", classLevel: "IGCSE1", selectedSubjectIds: ["sec.igcse-mathematics"] };

describe("words an IGCSE student is given", () => {
  it("knows a forbidden word when it sees one", () => {
    for (const bad of ["for SS2", "WAEC/NECO", "₦500", "a Nigerian student", "JSS1"]) expect(found(bad)).not.toBeNull();
    for (const fine of ["IGCSE year 1", "Cambridge IGCSE", "$120", "assess"]) expect(found(fine)).toBeNull();
  });

  it("keeps the menu, the class and the exam to IGCSE", () => {
    // Even if a Nigerian exam were asked for by mistake, it is not listed.
    const nav = flatNav(navFor("secondary", { igcse: true, utme: true, ssce: true }));
    expect(nav.map((i) => i.href)).toContain("/igcse");
    for (const href of ["/utme", "/ssce", "/challenges"]) expect(nav.map((i) => i.href)).not.toContain(href);
    const words = [...nav.map((i) => i.label), ...["IGCSE1", "IGCSE2"].map(classLevelName), ...examTargetsOf("igcse").map(examLabel), IGCSE_YEARS_HINT, igcseReadyWords() ?? "", audienceFor(student)];
    for (const w of words) expect(found(w), w).toBeNull();
  });

  it("offers only IGCSE subjects, and places homework only in them", () => {
    const subjects = filterSubjectsForClass(getSubjects("secondary"), "IGCSE1");
    expect(subjects.length).toBeGreaterThan(0);
    for (const s of subjects) expect(s.curricula).toEqual(["Cambridge"]);
    const ids = (classLevel: string) => new Set(levelEntries({ educationLevel: "secondary", classLevel }).map((e) => e.id.split(".").slice(0, 2).join(".")));
    expect([...ids("IGCSE2")].every((id) => getSubject(id)?.curricula.includes("Cambridge"))).toBe(true);
    expect([...ids("SS2")].some((id) => getSubject(id)?.curricula.includes("Cambridge"))).toBe(false);
  });

  it("speaks of Cambridge IGCSE in every prompt", () => {
    const context = { ageBand: "14-16", educationLevel: "secondary", curriculum: "igcse" as const, subjectName: "IGCSE Mathematics", objectives: [], alternateExplanation: false };
    const prompts: Record<string, string> = {
      tutor: buildSystemPrompt(context),
      "tutor, younger student": buildSystemPrompt({ ...context, ageBand: "12-13" }),
      "notes on a highlight": selectionNotesSystem("igcse"),
      "notes on a drawing": notesSystem("igcse"),
    };
    for (const name of ["tutor", "tutor, younger student"]) for (const w of ["Cambridge IGCSE", "Extended", "method marks", "3 significant figures", "any country"]) expect(prompts[name]).toContain(w);
    for (const s of SKILLS) {
      const skill = dialogueSkill(s.id);
      if (skill) prompts[s.id] = buildSystemPrompt({ ...context, skill: toTutorSkill(skill, "igcse") });
    }
    for (const listed of kindsFor("secondary", "igcse")) {
      const kind = { ...listed, curriculum: "igcse" as const };
      prompts[`interview ${kind.id}`] = [planSystem(kind), followUpSystem(kind), reportSystem(kind, true), kind.title, kind.blurb].join("\n");
    }
    for (const [name, text] of Object.entries(prompts)) expect(found(text), name).toBeNull();
    for (const surface of ["lesson", "question"] as const) for (const chip of chipsFor("secondary", surface, "igcse")) expect(found(chip.prompt), chip.label).toBeNull();
  });

  it("lists no skill or interview made for the Nigerian exams", () => {
    const { available, comingSoon } = buildSkillsLibrary(student);
    for (const s of [...available.map((a) => a.skill), ...comingSoon.flatMap((c) => c.skills)]) expect(found(`${s.name} ${s.summary}`), s.id).toBeNull();
    expect(kindsFor("secondary", "igcse").map((k) => k.id)).not.toContain("oral-english");
  });

  it("finds none in the IGCSE content", () => {
    const files = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith(".json") ? [path.join(dir, e.name)] : [])) : []);
    const content = path.join(process.cwd(), "content");
    const all = [...files(path.join(content, "subjects", "igcse-mathematics")), ...files(path.join(content, "exams", "igcse"))];
    expect(all.length).toBeGreaterThan(0);
    const bad = all.flatMap((f) => {
      const word = found(readFileSync(f, "utf8"));
      return word ? [`${path.relative(content, f)}: ${word}`] : [];
    });
    expect(bad).toEqual([]);
  });
});

describe("words everyone else is given", () => {
  it("are the ones they had before", () => {
    const usual = { ageBand: "14-16", educationLevel: "secondary", subjectName: "Mathematics", objectives: [], alternateExplanation: false };
    expect(buildSystemPrompt({ ...usual, curriculum: "nigerian" })).toBe(buildSystemPrompt(usual));
    expect(buildSystemPrompt(usual)).toContain("a senior secondary student preparing for WAEC, NECO or JAMB");
    expect(chipsFor("secondary", "lesson").at(-1)?.prompt).toBe("How does this show up in WAEC/NECO/JAMB, and what should I watch out for?");
    expect(toTutorSkill(dialogueSkill("analogy")!, "nigerian").rule).toContain("a Nigerian student meets in daily life (a market, a bus, a kitchen");
    expect(notesSystem()).toContain("a Nigerian secondary school or university");
    expect(selectionNotesSystem()).toContain("a secondary or university student in Nigeria");
    expect(kindsFor("secondary").map((k) => k.id)).toContain("oral-english");
    expect(audienceFor({ educationLevel: "secondary", classLevel: "SS2" })).toBe("a JSS1 student");
    expect(planSystem(kindsFor("secondary")[2]!)).toMatch(/real life in Nigeria[\s\S]*a Nigerian secondary school pupil/);
  });
});

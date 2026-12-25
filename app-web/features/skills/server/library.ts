import "server-only";
import { getContentIndex, getSubtopic } from "@/lib/content/loader";
import { classLevelsForSubtopic, isClassVisible, isYearGated } from "@/lib/content/class-visibility";
import { SKILL_CATEGORIES, skillsForLevel } from "@/lib/domain/skills/catalogue";
import { skillLevelFor } from "@/lib/domain/skills/levels";
import type { SkillDefinition } from "@/lib/domain/skills/types";
import { isIgcse } from "@/lib/domain/student/curriculum";
import type { StudentProfile } from "@/lib/domain/student/types";
import { lessonHref, skillHref } from "./lesson-scope";

export interface ReadyLesson {
  name: string;
  subjectName: string;
  href: string;
}

export interface LibrarySkill {
  skill: SkillDefinition;
  /** Lessons this student can open that already have this skill prepared. */
  readyLessons: ReadyLesson[];
}

export interface SkillsLibrary {
  available: LibrarySkill[];
  comingSoon: Array<{ id: string; name: string; lead: string; skills: SkillDefinition[] }>;
  readyLessonCount: number;
}

/** The /skills page, derived on read: what this student's level can use now, and what is coming. */
export function buildSkillsLibrary(profile: StudentProfile): SkillsLibrary {
  // "Naija examples" is for students in Nigeria's own curriculum.
  const skills = skillsForLevel(skillLevelFor(profile)).filter((skill) => !(isIgcse(profile) && skill.variant === "naija"));
  const ready = readyLessonsBySkill(profile);

  const available = skills
    .filter((skill) => skill.status === "available")
    .map((skill) => ({ skill, readyLessons: ready.get(skill.id) ?? [] }));

  const comingSoon = SKILL_CATEGORIES.map((category) => ({
    ...category,
    skills: skills.filter((skill) => skill.status === "planned" && skill.category === category.id),
  })).filter((category) => category.skills.length > 0);

  const lessons = new Set(available.flatMap((entry) => entry.readyLessons.map((lesson) => lesson.href)));
  return { available, comingSoon, readyLessonCount: lessons.size };
}

function readyLessonsBySkill(profile: StudentProfile): Map<string, ReadyLesson[]> {
  const bySkill = new Map<string, ReadyLesson[]>();
  for (const prepared of getContentIndex().preparedSkillById.values()) {
    const entry = getSubtopic(prepared.subtopicId);
    if (!entry || entry.subject.level !== profile.educationLevel) continue;
    if (isYearGated(entry.subject) && !isClassVisible(profile.classLevel, classLevelsForSubtopic(entry.topic, entry.subtopic))) continue;
    const list = bySkill.get(prepared.skill) ?? [];
    list.push({
      name: entry.subtopic.name,
      subjectName: entry.subject.name,
      href: skillHref(lessonHref(entry.subject.id, entry.topic.id, entry.subtopic.id), prepared.skill),
    });
    bySkill.set(prepared.skill, list);
  }
  return bySkill;
}

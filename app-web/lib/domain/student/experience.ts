import type { ProgressionMode } from "@/lib/domain/mastery/progression";
import { isIgcse } from "./curriculum";
import type { EducationLevel, StudentProfile } from "./types";

/**
 * One place decides how an education level behaves and reads. Pages, the shell
 * and the progression seam all consult this rather than testing
 * `educationLevel` inline, so adding a level or running an experiment means
 * editing this file instead of hunting conditionals.
 */
export interface ExperienceCopy {
  /** What the home route is called. */
  home: string;
  /** What the library route is called. */
  catalogue: string;
  /** What a subject package is called in prose: "subject" / "course". */
  container: string;
  /** What a topic is called: "topic" / "module". */
  module: string;
  /** What a subtopic is called: "subtopic" / "unit". */
  unit: string;
}

export interface ExperienceConfig {
  level: EducationLevel;
  progressionMode: ProgressionMode;
  /** XP totals, streaks and score celebrations. Off for undergraduates. */
  gamification: boolean;
  /** Questions per practice session. */
  practiceSessionLength: number;
  copy: ExperienceCopy;
}

const SECONDARY: ExperienceConfig = {
  level: "secondary",
  progressionMode: "sequential",
  gamification: true,
  practiceSessionLength: 20,
  copy: { home: "Today", catalogue: "Library", container: "subject", module: "topic", unit: "subtopic" },
};

/** Cambridge IGCSE is one course over two years, so every lesson is open from the first day. The rest is as at any school. */
const IGCSE: ExperienceConfig = { ...SECONDARY, progressionMode: "open" };

const UNDERGRADUATE: ExperienceConfig = {
  level: "undergraduate",
  progressionMode: "open",
  gamification: false,
  practiceSessionLength: 12,
  copy: { home: "Dashboard", catalogue: "Courses", container: "course", module: "module", unit: "unit" },
};

export function experienceFor(profile: Pick<StudentProfile, "educationLevel" | "classLevel">): ExperienceConfig {
  if (profile.educationLevel === "undergraduate") return UNDERGRADUATE;
  return isIgcse(profile) ? IGCSE : SECONDARY;
}

export function experienceForLevel(level: EducationLevel): ExperienceConfig {
  return level === "undergraduate" ? UNDERGRADUATE : SECONDARY;
}

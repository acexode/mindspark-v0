import type { AgeBand, EducationLevel, ExamTarget, LearningGoal } from "@/lib/domain/student/types";

/** Everything the onboarding wizard collects. It is one object so a draft can be saved and restored whole. */
export interface WizardData {
  name: string;
  level: EducationLevel;
  classLevel: string;
  ageBand: AgeBand;
  examTargets: ExamTarget[];
  institution: string;
  programmeId: string;
  semester: 1 | 2;
  selectedSubjects: string[];
  goal: LearningGoal;
}

export const STEP_TITLES = ["Your level", "Your studies", "Your courses", "Your goal", "Online tutor", "All set"] as const;
export const LAST_STEP = STEP_TITLES.length;
/** The step whose Continue button saves the profile; everything after it needs a saved profile (the tutor key). */
export const SAVE_STEP = 4;

export function defaultWizardData(level: EducationLevel, name: string, firstProgrammeId: string): WizardData {
  return {
    name,
    level,
    classLevel: level === "secondary" ? "SS2" : "Year1",
    ageBand: level === "secondary" ? "14-16" : "17-20",
    examTargets: [],
    institution: "",
    programmeId: firstProgrammeId,
    semester: 1,
    selectedSubjects: [],
    goal: "school",
  };
}

/** The reason a step cannot be left yet, or null. Steps that are optional never return one. */
export function stepError(step: number, data: WizardData, availableIds: Set<string>): string | null {
  if (step === 1 && data.name.trim().length < 2) return "Tell us your name so we know what to call you.";
  if (step === 3 && data.selectedSubjects.filter((id) => availableIds.has(id)).length === 0) {
    return data.level === "undergraduate" ? "Choose at least one course to continue." : "Choose at least one subject to continue.";
  }
  return null;
}

const DRAFT_KEY = "ms.onboarding.draft";

export interface Draft {
  step: number;
  data: WizardData;
}

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft;
    return parsed && typeof parsed.step === "number" && parsed.data ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage blocked: the wizard still works, it just will not resume.
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}

"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { EducationLevel } from "@/lib/domain/student/types";

const TutorLevelContext = createContext<EducationLevel>("secondary");

/** Lets deeply nested question cards pick the right tutor voice without prop-drilling the level. */
export function TutorLevelProvider({ level, children }: { level: EducationLevel; children: ReactNode }) {
  return <TutorLevelContext.Provider value={level}>{children}</TutorLevelContext.Provider>;
}

export function useTutorLevel(): EducationLevel {
  return useContext(TutorLevelContext);
}

export { chipsFor, type TutorChip } from "@/lib/domain/tutor/chips";

/** What the message box says before the student types. */
export function composerPlaceholder({ skill, awaitingAnswer, hasPalette, casual }: { skill?: string; awaitingAnswer: boolean; hasPalette: boolean; casual: boolean }): string {
  if (skill) return skill;
  if (awaitingAnswer) return "Type your answer…";
  if (hasPalette) return casual ? "Ask anything, or type / for skills" : "Ask a question, or type / for skills";
  return casual ? "I don't get why…" : "Ask a question…";
}

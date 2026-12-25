"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Curriculum } from "@/lib/domain/student/curriculum";

const CurriculumContext = createContext<Curriculum>("nigerian");

/** The signed-in student's curriculum, for the few client pieces that word things by it (tutor chips, the currency converter). */
export function CurriculumProvider({ curriculum, children }: { curriculum: Curriculum; children: ReactNode }) {
  return <CurriculumContext.Provider value={curriculum}>{children}</CurriculumContext.Provider>;
}

export const useCurriculum = (): Curriculum => useContext(CurriculumContext);

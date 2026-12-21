"use client";

import { createContext, useContext, type ReactNode } from "react";
import { shouldAskConfidence, type ConfidenceSurface } from "@/lib/domain/confidence/confidence";

interface ConfidenceSettings {
  /** The student's "Ask how sure I am" setting. */
  enabled: boolean;
  /** The student's local date, from the server, so the server render and the browser pick the same questions. */
  today: string;
}

// Off outside the student shell: a page that never set it up never asks.
const ConfidenceContext = createContext<ConfidenceSettings>({ enabled: false, today: "" });

export function ConfidenceProvider({ enabled, today, children }: ConfidenceSettings & { children: ReactNode }) {
  return <ConfidenceContext.Provider value={{ enabled, today }}>{children}</ConfidenceContext.Provider>;
}

/** Whether to ask how sure the student is before this question. Stable across reloads on the same day. */
export function useAsksConfidence(questionId: string | undefined, surface: ConfidenceSurface): boolean {
  const { enabled, today } = useContext(ConfidenceContext);
  if (!questionId) return false;
  return shouldAskConfidence({ questionId, surface, enabled }, today);
}

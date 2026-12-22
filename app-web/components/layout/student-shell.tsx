import type { ReactNode } from "react";
import { Sidebar, type AcademicSummary } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import type { NavEntry } from "@/lib/domain/student/navigation";
import { TutorLevelProvider } from "@/features/tutor/components/tutor-tone";
import { ConfidenceProvider } from "@/features/learning/components/confidence-context";
import type { EducationLevel } from "@/lib/domain/student/types";

interface StudentShellProps {
  children: ReactNode;
  level: EducationLevel;
  nav: NavEntry[];
  name: string;
  xp: number;
  streak: number;
  /** Present only for undergraduates — replaces the sidebar's XP/streak footer. */
  summary?: AcademicSummary;
  /** "Ask how sure I am", and the student's local date that seeds which questions ask. */
  confidence: { enabled: boolean; today: string };
}

export function StudentShell({ children, level, nav, name, xp, streak, summary, confidence }: StudentShellProps) {
  return (
    <div className="app-shell" data-level={level}>
      <Sidebar nav={nav} xp={xp} streak={streak} summary={summary} />
      <div className="app-main">
        <MobileNav nav={nav} name={name} />
        <main className="app-content">
          <TutorLevelProvider level={level}>
            <ConfidenceProvider enabled={confidence.enabled} today={confidence.today}>
              {children}
            </ConfidenceProvider>
          </TutorLevelProvider>
        </main>
      </div>
    </div>
  );
}

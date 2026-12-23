import type { ReactNode } from "react";
import { Sidebar, type AcademicSummary } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import type { NavItem } from "@/lib/domain/student/experience";
import { TutorLevelProvider } from "@/features/tutor/components/tutor-tone";
import { CalculatorHost } from "@/features/calculator/components/calculator-host";
import type { EducationLevel } from "@/lib/domain/student/types";

interface StudentShellProps {
  children: ReactNode;
  level: EducationLevel;
  nav: NavItem[];
  name: string;
  xp: number;
  streak: number;
  /** Present only for undergraduates — replaces the sidebar's XP/streak footer. */
  summary?: AcademicSummary;
}

export function StudentShell({ children, level, nav, name, xp, streak, summary }: StudentShellProps) {
  return (
    <div className="app-shell" data-level={level}>
      <Sidebar nav={nav} xp={xp} streak={streak} summary={summary} />
      <div className="app-main">
        <MobileNav nav={nav} name={name} />
        <main className="app-content">
          <TutorLevelProvider level={level}>{children}</TutorLevelProvider>
        </main>
      </div>
      <CalculatorHost />
    </div>
  );
}

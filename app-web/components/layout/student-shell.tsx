import type { ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { StudentFooter, type AcademicSummary } from "./student-footer";
import { CurriculumProvider } from "./curriculum-context";
import { MobileNav } from "./mobile-nav";
import type { NavEntry } from "@/lib/domain/student/navigation";
import { TutorLevelProvider } from "@/features/tutor/components/tutor-tone";
import { CalculatorHost } from "@/features/calculator/components/calculator-host";
import { ConfidenceProvider } from "@/features/learning/components/confidence-context";
import type { Curriculum } from "@/lib/domain/student/curriculum";
import type { EducationLevel } from "@/lib/domain/student/types";

/** The five destinations that fit a thumb-reachable tab bar; everything else is in the menu sheet. */
const TAB_HREFS = ["/home", "/library", "/quiz", "/practice", "/tutor"];

interface StudentShellProps {
  children: ReactNode;
  level: EducationLevel;
  curriculum: Curriculum;
  nav: NavEntry[];
  name: string;
  xp: number;
  streak: number;
  /** Present only for undergraduates — replaces the sidebar's XP/streak footer. */
  summary?: AcademicSummary;
  /** "Ask how sure I am", and the student's local date that seeds which questions ask. */
  confidence: { enabled: boolean; today: string };
}

export function StudentShell({ children, level, curriculum, nav, name, xp, streak, summary, confidence }: StudentShellProps) {
  return (
    <CurriculumProvider curriculum={curriculum}>
      <div className="app-shell" data-level={level}>
        <Sidebar nav={nav} homeHref="/home" footer={<StudentFooter xp={xp} streak={streak} summary={summary} />} />
        <div className="app-main">
          <MobileNav nav={nav} name={name} homeHref="/home" profileHref="/profile" tabs={TAB_HREFS} />
          <main className="app-content">
            <TutorLevelProvider level={level}>
              <ConfidenceProvider enabled={confidence.enabled} today={confidence.today}>
                {children}
              </ConfidenceProvider>
            </TutorLevelProvider>
          </main>
        </div>
        <CalculatorHost />
      </div>
    </CurriculumProvider>
  );
}

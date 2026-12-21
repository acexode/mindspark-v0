import { redirect } from "next/navigation";
import { StudentShell } from "@/components/layout/student-shell";
import type { AcademicSummary } from "@/components/layout/sidebar";
import { getProgramme, getSubject } from "@/lib/content/loader";
import { DRAFTING_COURSE_ID } from "@/lib/domain/drafting/prompt";
import { experienceFor } from "@/lib/domain/student/experience";
import { localDate } from "@/lib/domain/student/activity";
import { asksConfidence } from "@/lib/domain/student/types";
import { readProfile } from "@/lib/server/profile/store";
import { currentAccount } from "@/lib/server/auth";
import { getPrivacyNotice } from "@/lib/content/legal";
import { needsConsent } from "@/lib/domain/privacy/consent";
import { ssceEligible } from "@/lib/server/ssce/access";
import { utmeEligible } from "@/lib/server/utme/access";

function academicSummaryFor(profile: NonNullable<Awaited<ReturnType<typeof readProfile>>>): AcademicSummary | undefined {
  if (profile.educationLevel !== "undergraduate") return undefined;

  const programme = profile.programmeId ? getProgramme(profile.programmeId) : null;
  const courses = profile.selectedSubjectIds.map((id) => getSubject(id)).filter((s) => s !== null);

  return {
    programmeShortName: programme?.shortName ?? profile.programme ?? "Undergraduate",
    year: profile.classLevel,
    semester: profile.currentSemester ?? 1,
    enrolledCount: courses.length,
    totalUnits: courses.reduce((sum, course) => sum + (course.creditUnits ?? 0), 0),
  };
}

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const profile = await readProfile();
  if (!profile) redirect("/signup");
  if (!profile.onboarded) redirect("/onboarding");
  // An account that hasn't agreed to this version of the privacy notice is asked once; a guest never is.
  if (needsConsent(profile.consent, profile.educationLevel, getPrivacyNotice().version) && (await currentAccount())) redirect("/privacy/agree?next=/home");

  const experience = experienceFor(profile);
  // The drafting studio belongs to the AutoCAD course, so only students enrolled in it see it.
  let nav = profile.selectedSubjectIds.includes(DRAFTING_COURSE_ID)
    ? [...experience.nav.slice(0, -2), { href: "/drafting", label: "Drafting", icon: "PencilRuler" }, ...experience.nav.slice(-2)]
    : experience.nav;
  // UTME prep sits right after Today for SS2 and SS3; guests see it too and are asked to sign up there.
  // The mistakes notebook sits right after Quiz (Assessments), where most mistakes are made.
  const afterQuiz = nav.findIndex((item) => item.href === "/quiz") + 1;
  nav = [...nav.slice(0, afterQuiz), { href: "/mistakes", label: "Mistakes", icon: "Notebook" }, ...nav.slice(afterQuiz)];
  if (utmeEligible(profile)) nav = [nav[0], { href: "/utme", label: "UTME", icon: "Target" }, ...nav.slice(1)];
  // WAEC/NECO prep follows UTME for the same students.
  if (ssceEligible(profile)) nav = [...nav.slice(0, 2), { href: "/ssce", label: "WAEC/NECO", icon: "Certificate" }, ...nav.slice(2)];

  return (
    <StudentShell
      level={profile.educationLevel}
      nav={nav}
      xp={profile.xp}
      streak={profile.streak}
      name={profile.preferredName}
      summary={academicSummaryFor(profile)}
      confidence={{ enabled: asksConfidence(profile), today: localDate() }}
    >
      {children}
    </StudentShell>
  );
}

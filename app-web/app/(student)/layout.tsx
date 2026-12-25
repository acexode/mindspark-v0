import { isAdultRole } from "@/lib/domain/auth/validation";
import { landingFor } from "@/lib/server/adults/landing";
import { redirect } from "next/navigation";
import { StudentShell } from "@/components/layout/student-shell";
import type { AcademicSummary } from "@/components/layout/student-footer";
import { getProgramme, getSubject } from "@/lib/content/loader";
import { DRAFTING_COURSE_ID } from "@/lib/domain/drafting/prompt";
import { navFor } from "@/lib/domain/student/navigation";
import { localDate, studyStreak } from "@/lib/domain/student/activity";
import { asksConfidence } from "@/lib/domain/student/types";
import { readProfile } from "@/lib/server/profile/store";
import { currentAccount, currentProfileId } from "@/lib/server/auth";
import { savesForOffline } from "@/lib/server/mode";
import { ownerCode } from "@/lib/server/offline/owner";
import { OfflineOwner } from "@/features/offline/components/offline-owner";
import { mustAgree } from "@/lib/server/family/consent";
import { igcseEligible } from "@/lib/server/exams/access";
import { curriculumOf } from "@/lib/domain/student/curriculum";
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
  const account = await currentAccount();
  if (account && isAdultRole(account.role)) redirect(await landingFor(account));
  if (account?.temporaryPassword) redirect("/new-password");
  const profileId = await currentProfileId();
  const profile = await readProfile();
  if (!profile) redirect("/signup");
  if (!profile.onboarded) redirect("/onboarding");
  // An account that hasn't agreed to this version of the privacy notice is asked once; a guest never is.
  if (account && (await mustAgree(account.profileId, profile))) redirect("/privacy/agree?next=/home");

  // Guests in SS2 and SS3 see the exam pages too, and are asked to sign up there.
  const nav = navFor(profile.educationLevel, {
    igcse: igcseEligible(profile),
    utme: utmeEligible(profile),
    ssce: ssceEligible(profile),
    drafting: profile.selectedSubjectIds.includes(DRAFTING_COURSE_ID),
  });

  return (
    <StudentShell
      level={profile.educationLevel}
      curriculum={curriculumOf(profile)}
      nav={nav}
      xp={profile.xp}
      streak={studyStreak(profile.activity, localDate())}
      name={profile.preferredName}
      summary={academicSummaryFor(profile)}
      confidence={{ enabled: asksConfidence(profile), today: localDate() }}
    >
      {children}
      {profileId && <OfflineOwner owner={ownerCode(profileId)} offered={savesForOffline()} />}
    </StudentShell>
  );
}

import { getProgrammes, getSubject, getSubjects, idSlug } from "@/lib/content/loader";
import { toSelectableSubjects } from "@/features/onboarding/lib/selectable-subjects";
import { AccessibilityCard } from "@/features/profile/components/accessibility-card";
import { LearningCard } from "@/features/profile/components/learning-card";
import { ProfileHeader } from "@/features/profile/components/profile-header";
import { StudiesCard, type StudyFact } from "@/features/profile/components/studies-card";
import { TutorKeyCard } from "@/features/profile/components/tutor-key-card";
import { YourDataCard } from "@/features/profile/components/your-data-card";
import { ParentsLinkCard } from "@/features/family/components/parents-link-card";
import { MemoryLinkCard } from "@/features/learning-memory/components/memory-link-card";
import { SavedLinkCard } from "@/features/offline/components/saved-links";
import { savesForOffline } from "@/lib/server/mode";
import { WhoLinkCard } from "@/features/school-lists/components/who-link-card";
import { factCount } from "@/lib/domain/learning-memory/facts";
import { readLearningMemory } from "@/lib/server/learning-memory/service";
import { guardiansOf } from "@/lib/server/adults/guardians";
import { classLevelName } from "@/lib/domain/classes/labels";
import { examLabel } from "@/lib/domain/student/curriculum";
import { currentAccount } from "@/lib/server/auth";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { maskApiKey } from "@/lib/domain/tutor/cloud-key";
import { asksConfidence, DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

export const metadata = { title: "Profile — Mindspark" };

const GOAL_LABEL: Record<StudentProfile["goal"], string> = {
  foundations: "Build strong foundations",
  school: "Improve school performance",
  exam: "Prepare for an exam",
  research: "Go deeper for research",
};

function studyFacts(profile: StudentProfile, courseCount: number, unitCount: number): StudyFact[] {
  const undergraduate = profile.educationLevel === "undergraduate";
  const facts: StudyFact[] = [{ label: "Level", value: undergraduate ? "University" : "Secondary school" }];
  if (undergraduate) {
    facts.push({ label: "Programme", value: [profile.programme, profile.institution].filter(Boolean).join(" · ") || "Not set" });
    facts.push({ label: "Year · semester", value: `${classLevelName(profile.classLevel)} · Semester ${profile.currentSemester ?? 1}` });
    facts.push({ label: "Courses", value: `${courseCount} course${courseCount === 1 ? "" : "s"} · ${unitCount} unit${unitCount === 1 ? "" : "s"}` });
  } else {
    const exams = profile.examTargets.filter((t) => t !== "none");
    facts.push({ label: "Class", value: classLevelName(profile.classLevel) });
    facts.push({ label: "Exams", value: exams.length > 0 ? exams.map(examLabel).join(", ") : "None selected" });
    facts.push({ label: "Subjects", value: `${courseCount} subject${courseCount === 1 ? "" : "s"}` });
  }
  facts.push({ label: "Goal", value: GOAL_LABEL[profile.goal] });
  return facts;
}

export default async function ProfilePage() {
  const saved = await readProfile();
  const profile = saved ?? { ...DEFAULT_STUDENT_PROFILE };
  const tutorKey = await getTutorKey();
  const account = await currentAccount();
  // Linking a parent needs an account to link to, and the database.
  const parents = account && schoolsAvailable() ? (await guardiansOf(account.profileId)).length : null;
  const subjects = toSelectableSubjects(getSubjects());
  const programmes = getProgrammes();
  const mySubjects = profile.selectedSubjectIds.map((id) => getSubject(id)).filter((s) => s !== null);
  const units = mySubjects.reduce((sum, s) => sum + (s.creditUnits ?? 0), 0);
  const undergraduate = profile.educationLevel === "undergraduate";
  const memory = await readLearningMemory(profile, await currentSessionId());

  return (
    <section className="page profile-page">
      <ProfileHeader name={profile.preferredName} signInName={account ? (account.kind === "username" ? `@${account.signInName}` : account.signInName) : null} joinedAt={account?.createdAt ?? null} />

      <div className="profile-grid">
        <div className="profile-grid__main">
          <StudiesCard
            facts={studyFacts(profile, mySubjects.length, units)}
            courses={mySubjects.map((subject) => ({
              id: subject.id,
              label: subject.courseCode ?? subject.name,
              href: `/library/${idSlug(subject.id)}`,
              accent: subject.accentColor,
            }))}
            profile={profile}
            subjects={subjects}
            programmes={programmes}
            courseNoun={undergraduate ? "course" : "subject"}
          />
          <MemoryLinkCard count={factCount(memory)} />
          {savesForOffline() && <SavedLinkCard />}
          <WhoLinkCard />
          {parents !== null && <ParentsLinkCard linked={parents} />}
          <LearningCard askConfidence={asksConfidence(profile)} />
          <TutorKeyCard maskedKey={tutorKey ? maskApiKey(tutorKey) : null} />
          <YourDataCard signedIn={Boolean(account)} hasProfile={saved !== null} imports={profile.imports ?? []} />
        </div>
        <AccessibilityCard initial={profile.accessibilityPreferences} />
      </div>
    </section>
  );
}

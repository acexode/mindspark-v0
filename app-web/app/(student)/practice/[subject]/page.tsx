import { notFound } from "next/navigation";
import { getQuestionsForSubject, resolveSubjectSlug, idSlug } from "@/lib/content/loader";
import { passagesFor } from "@/lib/content/passages";
import { toPublicQuestion } from "@/lib/content/schema";
import { filterQuestionsByClass } from "@/lib/content/class-visibility";
import { filterQuestionsByUnlockedTopics, progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { experienceFor } from "@/lib/domain/student/experience";
import { PracticeSession } from "@/features/practice/components/practice-session";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

export default async function SubjectPracticePage({
  params,
}: {
  params: Promise<{ subject: string }>;
}) {
  const { subject: subjectSlug } = await params;
  const profile = await readProfileOrDefault();
  const subject = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!subject) notFound();

  const progression = subjectProgression(subject, progressionContextFor(profile));
  const questions = filterQuestionsByUnlockedTopics(
    filterQuestionsByClass(getQuestionsForSubject(subject.id), subject, profile.classLevel),
    progression.unlockedSubtopicIds,
  );
  if (questions.length === 0) {
    return (
      <section className="page">
        <EmptyState
          title={`No questions yet for ${subject.name}`}
          description="Choose another subject or topic to practise."
          actionLabel="Back to practice"
          actionHref="/practice"
        />
      </section>
    );
  }

  const experience = experienceFor(profile);

  return (
    <div className="page" style={{ ["--accent" as string]: subject.accentColor }}>
      <PracticeSession
        key={subject.id}
        title={`${subject.name} — mixed practice`}
        scopeLabel={subject.name}
        questions={questions.map(toPublicQuestion)}
        passages={passagesFor(questions)}
        backHref="/practice"
        subjectSlug={idSlug(subject.id)}
        sessionLength={experience.practiceSessionLength}
        gamified={experience.gamification}
      />
    </div>
  );
}

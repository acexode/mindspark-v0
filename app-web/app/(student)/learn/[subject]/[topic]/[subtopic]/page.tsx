import { notFound } from "next/navigation";
import {
  getLesson,
  getQuestionById,
  preparedSkillIdsFor,
  getRevisionCard,
  getWorkedExamples,
  idSlug,
  resolveSubjectSlug,
  resolveSubtopicSlug,
  resolveTopicSlug,
} from "@/lib/content/loader";
import { toPublicLesson, toPublicQuestion } from "@/lib/content/schema";
import { passagesFor } from "@/lib/content/passages";
import { classLevelsForSubtopic, isClassVisible, isYearGated } from "@/lib/content/class-visibility";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { LessonPlayer } from "@/features/lesson/components/lesson-player";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { experienceFor } from "@/lib/domain/student/experience";
import { EmptyState } from "@/components/ui/empty-state";
import { DraftBadge } from "@/components/ui/draft-badge";
import { isDraftContent } from "@/lib/content/availability";
import { lessonSkills } from "@/lib/domain/skills/catalogue";
import { skillLevelFor } from "@/lib/domain/skills/levels";
import { audienceFor, teachBackOffered } from "@/lib/domain/teach-back/spec";
import { teachBackModelAvailable } from "@/lib/server/teach-back/model";
import { TeachBackInvite } from "@/features/teach-back/components/teach-back-invite";
import { ExamplesSection, exampleCard } from "@/features/worked-examples/components/examples-section";
import { walkedExampleIds } from "@/lib/server/worked-examples/walked";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ subject: string; topic: string; subtopic: string }>;
}) {
  const { subject: subjectSlug, topic: topicSlug, subtopic: subtopicSlug } = await params;

  const profile = await readProfileOrDefault();
  const subject = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!subject) notFound();
  const topic = resolveTopicSlug(subject, topicSlug);
  if (!topic) notFound();
  const subtopic = resolveSubtopicSlug(topic, subtopicSlug);
  if (!subtopic) notFound();

  if (isYearGated(subject) && !isClassVisible(profile.classLevel, classLevelsForSubtopic(topic, subtopic))) {
    notFound();
  }
  const progression = subjectProgression(subject, progressionContextFor(profile));
  if (!progression.isUnlocked(topic.id)) {
    const reason = progression.lockReason(topic.id);
    const blocker = progression.blocker(topic.id);
    return (
      <section className="page">
        <EmptyState
          title={`${topic.name} is locked`}
          description={reason ?? "Finish the previous topic first."}
          descriptionLabel="Why this is locked"
          actionLabel={blocker ? `Go to ${blocker.name}` : `Back to ${subject.name}`}
          actionHref={
            blocker
              ? (`/library/${subjectSlug}/${idSlug(blocker.id)}` as never)
              : (`/library/${subjectSlug}` as never)
          }
        />
      </section>
    );
  }

  const lesson = getLesson(subtopic.id);
  if (!lesson) {
    return (
      <section className="page">
        <EmptyState
          title={`No lesson published for ${subtopic.name} yet`}
          description="You can still practise this subtopic if it has questions."
          actionLabel={`Back to ${topic.name}`}
          actionHref={`/library/${subjectSlug}/${topicSlug}` as never}
        />
      </section>
    );
  }

  const checkQuestions = lesson.blocks
    .filter((block): block is { type: "check"; questionId: string } => block.type === "check")
    .map((block) => getQuestionById(block.questionId))
    .filter((question) => question !== null)
    .map(toPublicQuestion);

  const orderedUnits = [...topic.subtopics].sort((a, b) => a.order - b.order);
  const unitIndex = orderedUnits.findIndex((s) => s.id === subtopic.id);
  const prevUnit = unitIndex > 0 ? orderedUnits[unitIndex - 1] : null;
  const nextUnit = unitIndex >= 0 && unitIndex < orderedUnits.length - 1 ? orderedUnits[unitIndex + 1] : null;
  const unitHref = (unit: (typeof orderedUnits)[number]) => `/learn/${subjectSlug}/${topicSlug}/${idSlug(unit.id)}`;
  const preparedSkills = new Set(preparedSkillIdsFor(subtopic.id));
  const skillLevel = skillLevelFor(profile);
  const studyTools = lessonSkills(skillLevel).map((skill) => ({
    id: skill.id,
    name: skill.name,
    icon: skill.icon,
    href: `${unitHref(subtopic)}/skills/${skill.id}`,
    ready: preparedSkills.has(skill.id) || skill.renderer === "dialogue",
    inTutor: skill.renderer === "dialogue",
  }));
  const tutorSkills = { level: skillLevel, open: studyTools.filter((tool) => tool.ready && !tool.inTutor).map(({ id, href }) => ({ id, href })) };

  const offersTeachBack = teachBackOffered(lesson, lesson.teachBack ? true : await teachBackModelAvailable());
  const teachBackRecord = profile.teachBack?.[subtopic.id];
  const examples = getWorkedExamples(subtopic.id);
  const walked = examples.length > 0 ? await walkedExampleIds(subject.id) : new Set<string>();
  const exampleCards = examples.map((example) => exampleCard(example, `${unitHref(subtopic)}/examples/${idSlug(example.id)}`, walked.has(example.id)));

  return (
    <div className="lesson-page" style={{ ["--accent" as string]: subject.accentColor }}>
      {isDraftContent(subject.level, lesson.provenance) && <DraftBadge />}
      <LessonPlayer
        lesson={toPublicLesson(lesson)}
        checkQuestions={checkQuestions}
        passages={passagesFor(checkQuestions)}
        subjectId={subject.id}
        subjectName={subject.name}
        topicName={topic.name}
        subtopicName={subtopic.name}
        fullTutorHref={`/tutor?subtopic=${encodeURIComponent(subtopic.id)}`}
        practiceHref={`/practice/${subjectSlug}/${topicSlug}?subtopic=${idSlug(subtopic.id)}`}
        reviseHref={getRevisionCard(topic.id) ? `/revise/${subjectSlug}/${topicSlug}` : null}
        studyTools={studyTools}
        tutorSkills={tutorSkills}
        catalogueLabel={experienceFor(profile).copy.catalogue}
        breadcrumb={{
          subjectHref: `/library/${subjectSlug}`,
          topicHref: `/library/${subjectSlug}/${topicSlug}`,
        }}
        unitPosition={unitIndex >= 0 ? { index: unitIndex + 1, total: orderedUnits.length } : null}
        prevUnit={prevUnit ? { name: prevUnit.name, href: unitHref(prevUnit) } : null}
        nextUnit={nextUnit ? { name: nextUnit.name, href: unitHref(nextUnit) } : null}
        workedExamples={exampleCards.length > 0 ? <ExamplesSection subtopicName={subtopic.name} cards={exampleCards} /> : null}
        teachBack={
          offersTeachBack ? (
            <TeachBackInvite
              href={`${unitHref(subtopic)}/teach-back`}
              subtopicName={subtopic.name}
              audience={audienceFor(profile)}
              best={teachBackRecord?.best}
              badge={Boolean(teachBackRecord?.badgeOn)}
            />
          ) : null
        }
      />
    </div>
  );
}

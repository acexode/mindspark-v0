import { notFound } from "next/navigation";
import {
  getQuestions,
  idSlug,
  resolveSubjectSlug,
  resolveSubtopicSlug,
  resolveTopicSlug,
} from "@/lib/content/loader";
import { toPublicQuestion } from "@/lib/content/schema";
import { classLevelsForSubtopic, filterQuestionsByClass, isClassVisible, isTopicVisibleToClass, isYearGated } from "@/lib/content/class-visibility";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { experienceFor } from "@/lib/domain/student/experience";
import { answeredIdsFor, coverageOf, coveredSubtopicIds, partitionByAnswered } from "@/lib/domain/student/coverage";
import { PracticeSession } from "@/features/practice/components/practice-session";
import { EmptyState } from "@/components/ui/empty-state";
import { DraftBadge } from "@/components/ui/draft-badge";
import { isDraftContent } from "@/lib/content/availability";
import { workspaceLinks } from "@/lib/server/maths-workspace/problems";

export const dynamic = "force-dynamic";

export default async function TopicPracticePage({
  params,
  searchParams,
}: {
  params: Promise<{ subject: string; topic: string }>;
  searchParams: Promise<{ subtopic?: string }>;
}) {
  const { subject: subjectSlug, topic: topicSlug } = await params;
  const { subtopic: subtopicSlug } = await searchParams;

  const profile = await readProfileOrDefault();
  const subject = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!subject) notFound();
  const topic = resolveTopicSlug(subject, topicSlug);
  if (!topic) notFound();

  if (isYearGated(subject) && !isTopicVisibleToClass(profile.classLevel, topic)) notFound();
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
          actionLabel={blocker ? `Practise ${blocker.name}` : `Back to ${subject.name}`}
          actionHref={
            blocker
              ? (`/practice/${subjectSlug}/${idSlug(blocker.id)}` as never)
              : (`/library/${subjectSlug}` as never)
          }
        />
      </section>
    );
  }
  const subtopic = subtopicSlug ? resolveSubtopicSlug(topic, subtopicSlug) : null;
  if (subtopic && isYearGated(subject) && !isClassVisible(profile.classLevel, classLevelsForSubtopic(topic, subtopic))) notFound();

  /**
   * Practising a whole topic draws only on subtopics the student has actually
   * reached. Asking about later subtopics of a topic they have just started is
   * both discouraging and useless as mastery evidence. Choosing one subtopic
   * explicitly is always honoured.
   */
  const topicSubtopicIds = topic.subtopics.map((entry) => entry.id);
  const covered = subtopic ? [subtopic.id] : coveredSubtopicIds(profile, topicSubtopicIds);

  if (!subtopic && covered.length === 0) {
    const first = topic.subtopics[0];
    return (
      <section className="page">
        <EmptyState
          title={`Study ${topic.name} before practising it`}
          description="Practice covers the subtopics you have already worked through. Open the first lesson and come back."
          actionLabel={first ? `Start ${first.name}` : `Back to ${topic.name}`}
          actionHref={
            first
              ? (`/learn/${subjectSlug}/${topicSlug}/${idSlug(first.id)}` as never)
              : (`/library/${subjectSlug}/${topicSlug}` as never)
          }
        />
      </section>
    );
  }

  const allQuestions = filterQuestionsByClass(
    covered.flatMap((id) => getQuestions(id)),
    subject,
    profile.classLevel,
  );
  const answered = answeredIdsFor(profile.answeredQuestionIds, covered);
  const coverage = coverageOf(answered, allQuestions.map((question) => question.id));
  /** Unseen questions first; once the bank is exhausted it reopens for revision. */
  const { questions, revisiting } = partitionByAnswered(allQuestions, answered);
  const scopeLabel = subtopic ? `${subject.name} · ${subtopic.name}` : `${subject.name} · ${topic.name}`;

  if (allQuestions.length === 0) {
    return (
      <section className="page">
        <EmptyState
          title={`No questions yet for ${subtopic?.name ?? topic.name}`}
          description="Try another topic in this subject."
          actionLabel={`Back to ${subject.name}`}
          actionHref={`/library/${subjectSlug}` as never}
        />
      </section>
    );
  }

  const nextTopic = progression.items[progression.items.findIndex((item) => item.id === topic.id) + 1];
  const experience = experienceFor(profile);
  /** Nothing unlocks in open mode, so there is no checkpoint to record. */
  const isCheckpoint = !subtopic && experience.progressionMode === "sequential";

  return (
    <div className="page" style={{ ["--accent" as string]: subject.accentColor }}>
      {allQuestions.some((q) => isDraftContent(subject.level, q.provenance)) && <DraftBadge />}
      <PracticeSession
        key={subtopic?.id ?? topic.id}
        title={subtopic ? subtopic.name : topic.name}
        scopeLabel={scopeLabel}
        questions={questions.map(toPublicQuestion)}
        backHref={`/library/${subjectSlug}/${topicSlug}`}
        subjectSlug={idSlug(subject.id)}
        sessionLength={experience.practiceSessionLength}
        gamified={experience.gamification}
        coverage={coverage}
        revisiting={revisiting}
        workspaceHrefs={workspaceLinks(questions.map((q) => q.id), subject.id)}
        checkpointTopicId={isCheckpoint ? topic.id : undefined}
        nextTopicName={isCheckpoint ? (nextTopic?.name ?? null) : undefined}
        stuckLinks={Object.fromEntries(
          topic.subtopics
            .filter((s) => covered.includes(s.id))
            .map((s) => [s.id, { name: s.name, href: `/learn/${subjectSlug}/${topicSlug}/${idSlug(s.id)}/stuck` }]),
        )}
      />
    </div>
  );
}

import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { teachBackOffered } from "@/lib/domain/teach-back/spec";
import { teachBackModelAvailable } from "@/lib/server/teach-back/model";
import { getLesson, getQuestions, getRevisionCard, getWorkedExamples, idSlug, resolveSubjectSlug, resolveTopicSlug } from "@/lib/content/loader";
import { filterTopicsForClass, isYearGated } from "@/lib/content/class-visibility";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { getRecord, isUnlocked, lockReason } from "@/lib/domain/mastery/mastery";
import { isStuck } from "@/lib/domain/knowledge-graph/root-causes";
import { coveredSubtopicIds } from "@/lib/domain/student/coverage";
import { LessonList, type LessonListItem } from "@/features/library/components/lesson-list";
import { EmptyState } from "@/components/ui/empty-state";
import { LessonTutor } from "@/features/tutor/components/lesson-tutor";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { ReviseLink } from "@/features/revision/components/revise-link";
import { problemsForTopic } from "@/lib/server/maths-workspace/problems";
import { getLabsForTopic } from "@/lib/content/labs";
import { labStateOf } from "@/lib/domain/labs/state";
import { LabsSection } from "@/features/labs/components/labs-section";
import { ChallengeLinks } from "@/features/challenges/components/challenge-links";
import { getConstructionsForTopic } from "@/lib/content/constructions";
import { placedPastIds } from "@/lib/domain/placement/state";
import { ConstructionsSection } from "@/features/board/components/constructions-section";
import { walkedExampleIds } from "@/lib/server/worked-examples/walked";
import { SaveTopic } from "@/features/offline/components/save-topic";
import { savesForOffline } from "@/lib/server/mode";
import { walkedLabel } from "@/lib/domain/worked-examples/walked";

export default async function TopicPage({
  params,
}: {
  params: Promise<{ subject: string; topic: string }>;
}) {
  const { subject: subjectSlug, topic: topicSlug } = await params;
  const profile = await readProfileOrDefault();
  const subject = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!subject) notFound();
  const rawTopic = resolveTopicSlug(subject, topicSlug);
  if (!rawTopic) notFound();

  const topic = (isYearGated(subject) ? filterTopicsForClass([rawTopic], profile.classLevel) : [rawTopic])[0];
  if (!topic) notFound();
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
  const placedPast = placedPastIds(profile.placement, profile.mastery);
  const nameById = new Map(
    subject.topics.flatMap((t) => t.subtopics.map((s) => [s.id, s.name] as const)),
  );

  const needsModel = topic.subtopics.some((s) => !getLesson(s.id)?.teachBack);
  const modelAvailable = needsModel ? await teachBackModelAvailable() : false;
  const walked = topic.subtopics.some((s) => getWorkedExamples(s.id).length > 0) ? await walkedExampleIds(subject.id) : new Set<string>();
  const items: LessonListItem[] = topic.subtopics.map((subtopic) => {
    const subtopicSlug = idSlug(subtopic.id);
    const questionCount = getQuestions(subtopic.id).length;
    const unlocked = isUnlocked(profile.mastery, subtopic.prerequisites, placedPast);
    const examples = getWorkedExamples(subtopic.id);
    const record = getRecord(profile.mastery, subtopic.id);
    return {
      id: subtopic.id,
      name: subtopic.name,
      summary: subtopic.summary,
      objectives: subtopic.objectives,
      record,
      reached: coveredSubtopicIds(profile, [subtopic.id]).length > 0,
      learnHref: getLesson(subtopic.id) ? `/learn/${subjectSlug}/${topicSlug}/${subtopicSlug}` : null,
      practiceHref: questionCount > 0 ? `/practice/${subjectSlug}/${topicSlug}?subtopic=${subtopicSlug}` : null,
      questionCount,
      suggestion: unlocked ? null : lockReason(profile.mastery, subtopic.prerequisites, (id) => nameById.get(id) ?? id, placedPast),
      placedPast: placedPast.has(subtopic.id),
      teachBack: teachBackLink(subtopic.id, `/learn/${subjectSlug}/${topicSlug}/${subtopicSlug}/teach-back`),
      stuckHref: isStuck(record) ? `/learn/${subjectSlug}/${topicSlug}/${subtopicSlug}/stuck` : null,
      examples:
        examples.length > 0
          ? { count: examples.length, href: examplesHref(subtopic.id, subtopicSlug, examples[0].id), walked: walkedLabel(examples.map((e) => e.id), walked) }
          : null,
    };
  });
  /** The lesson's examples section when there is a lesson, otherwise the first walkthrough. */
  function examplesHref(subtopicId: string, subtopicSlug: string, firstId: string): string {
    const base = `/learn/${subjectSlug}/${topicSlug}/${subtopicSlug}`;
    return getLesson(subtopicId) ? `${base}#worked-examples` : `${base}/examples/${idSlug(firstId)}`;
  }
  function teachBackLink(subtopicId: string, href: string): LessonListItem["teachBack"] {
    const lesson = getLesson(subtopicId);
    const visited = Boolean(profile.visitedSubtopicIds[subtopicId]);
    if (!lesson || !visited || !teachBackOffered(lesson, modelAvailable)) return null;
    const record = profile.teachBack?.[subtopicId];
    return { href, best: record?.best, badge: Boolean(record?.badgeOn) };
  }
  const reachedCount = items.filter((i) => i.reached).length;
  const stepByStep = problemsForTopic(subject.id, topic.id).length;
  const nextUp = items.find((i) => !i.reached && !i.placedPast && i.learnHref) ?? null;

  return (
    <section className="page topic-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <header className="page-header">
        <div>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/library">Library</Link>
            <span aria-hidden>/</span>
            <Link href={`/library/${subjectSlug}` as Route}>{subject.name}</Link>
            <span aria-hidden>/</span>
            <span>{topic.name}</span>
          </nav>
          <h1>{topic.name}</h1>
          <p>{topic.summary}</p>
          <p className="subject-page-meta">
            {reachedCount} of {items.length} lessons started
            {(progression.practiceBest[topic.id] ?? 0) > 0 ? ` · best topic practice ${progression.practiceBest[topic.id]}%` : ""}
          </p>
        </div>
        <div className="header-actions">
          {getRevisionCard(topic.id) && <ReviseLink href={`/revise/${subjectSlug}/${topicSlug}`} />}
          {nextUp?.learnHref && (
            <Link className="primary-action" href={nextUp.learnHref as Route}>
              {reachedCount === 0 ? "Start" : "Next"}: {nextUp.name}
            </Link>
          )}
          {reachedCount > 0 && (
            <Link className={nextUp ? "secondary-action" : "primary-action"} href={`/practice/${subjectSlug}/${topicSlug}` as Route}>
              Practise this topic
            </Link>
          )}
          {stepByStep > 0 && (
            <Link className="secondary-action" href={`/workspace/${subjectSlug}?topic=${topicSlug}` as Route}>
              Work step by step
            </Link>
          )}
        </div>
        {savesForOffline() && <SaveTopic subjectSlug={subjectSlug} topicId={topic.id} name={topic.name} />}
      </header>

      <LessonList items={items} />

      <LabsSection labs={getLabsForTopic(topic.id)} state={labStateOf(profile)} place="topic" />
      <ChallengeLinks id={topic.id} name={topic.name} profile={profile} />
      <ConstructionsSection tasks={getConstructionsForTopic(topic.id)} state={profile.constructions} more={{ count: 4, href: `/board/construct/${subjectSlug}` }} title="Construct it" />

      <LessonTutor scope={{ subjectName: subject.name, topicId: topic.id }} heading={`Ask about ${topic.name}`} />
    </section>
  );
}

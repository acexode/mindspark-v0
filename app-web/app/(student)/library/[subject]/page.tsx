import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { getContentIndex, getLesson, getQuestions, resolveSubjectSlug } from "@/lib/content/loader";
import { courseAvailability, isDraftContent } from "@/lib/content/availability";
import { DraftBadge } from "@/components/ui/draft-badge";
import { CoursePreparing } from "@/features/study/components/course-preparing";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { TOPIC_PRACTICE_UNLOCK_PERCENT } from "@/lib/domain/mastery/progression";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { classLevelName } from "@/lib/domain/classes/labels";
import { isIgcse } from "@/lib/domain/student/curriculum";
import { TopicTrail } from "@/features/study/components/topic-trail";
import { subjectStateLabel } from "@/features/study/labels";
import { summaryFor } from "@/features/library/components/library-subjects";
import { TopicOutline, type OutlineTopic } from "@/features/library/components/topic-outline";
import { problemsForSubject } from "@/lib/server/maths-workspace/problems";
import { subjectMapData } from "@/lib/server/knowledge-graph/subject-map";
import { SubjectMap } from "@/features/knowledge-graph/components/subject-map";
import { SubjectViewTabs } from "@/features/knowledge-graph/components/subject-view-tabs";
import { getLabsForSubject } from "@/lib/content/labs";
import { labStateOf } from "@/lib/domain/labs/state";
import { LabsSection } from "@/features/labs/components/labs-section";
import { ChallengeLinks } from "@/features/challenges/components/challenge-links";
import { getConstructionsForSubject } from "@/lib/content/constructions";
import { PlacementLine } from "@/features/placement/components/placement-line";
import { PlacementOffer } from "@/features/placement/components/placement-offer";
import { placedPastIds } from "@/lib/domain/placement/state";
import { placeableSubject, placementOffers } from "@/lib/server/placement/service";
import { SaveSubject } from "@/features/offline/components/save-subject";
import { savesForOffline } from "@/lib/server/mode";
import { ConstructionsSection } from "@/features/board/components/constructions-section";

export default async function SubjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ subject: string }>;
  searchParams: Promise<{ view?: string; topic?: string; as?: string }>;
}) {
  const { subject: subjectSlug } = await params;
  const { view, topic: focusTopic, as: shownAs } = await searchParams;
  const showMap = view === "map";
  const profile = await readProfileOrDefault();
  const raw = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!raw) notFound();

  const progression = subjectProgression(raw, progressionContextFor(profile));
  const subject = progression.subject;
  if (subject.topics.length === 0) notFound();
  const isUndergraduate = profile.educationLevel === "undergraduate";
  const junior = !isUndergraduate && profile.classLevel.startsWith("JSS");
  const overview = buildSubjectOverview(raw, profile);
  const [placementOffer] = placementOffers(profile, [overview]);
  const canBePlaced = placeableSubject(profile, raw.id) !== null;
  // After a placement several topics are open at once, and all of them come before the next locked one.
  const openBefore = overview.topics.filter((t) => t.status === "current" || t.status === "open").length;
  const nextLocked = overview.topics.find((t) => t.status === "locked");
  const visible = new Set(subject.topics.flatMap((t) => t.subtopics.map((s) => s.id)));
  const stepByStep = problemsForSubject(raw.id).some((p) => visible.has(p.subtopicId ?? ""));

  const topics: OutlineTopic[] = subject.topics.map((topic) => {
    const readiness = isUndergraduate ? progression.readiness(topic.id) : null;
    return {
      topic,
      overview: overview.topics.find((t) => t.id === topic.id)!,
      lessons: Object.fromEntries(topic.subtopics.map((s) => [s.id, Boolean(getLesson(s.id))])),
      questionCounts: Object.fromEntries(topic.subtopics.map((s) => [s.id, getQuestions(s.id).length])),
      suggestion: readiness?.position === "ahead" ? readiness.suggestion : null,
    };
  });

  return (
    <section className="page subject-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <header className="page-header">
        <div>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/library">{isUndergraduate ? "Courses" : "Library"}</Link>
            <span aria-hidden>/</span>
            <span>{subject.name}</span>
          </nav>
          <h1>{subject.name}</h1>
          <p>{summaryFor(subject, junior)}</p>
          <p className="subject-page-meta">
            {isUndergraduate ? (
              <>
                {subject.courseCode ?? subject.shortName}
                {subject.creditUnits ? ` · ${subject.creditUnits} unit${subject.creditUnits === 1 ? "" : "s"}` : ""}
                {subject.semester ? ` · Semester ${subject.semester}` : ""}
              </>
            ) : (
              <>{isIgcse(profile) ? "Every topic, for both years" : `Showing ${classLevelName(profile.classLevel)} topics`}</>
            )}
            {/* WAEC, NECO and JAMB are senior exams: a junior student is shown the curriculum only. */}
            {subject.curricula.filter((c) => !junior || c === "NERDC").map((c) => (
              <span key={c} className="tag">
                {c === "Cambridge" ? "Cambridge IGCSE" : c}
              </span>
            ))}
          </p>
        </div>
        <div className="header-actions">
          <Link className="primary-action" href={`/practice/${subjectSlug}` as Route}>
            {isUndergraduate ? "Practise this course" : "Practise this subject"}
          </Link>
          <Link className="secondary-action" href={`/quiz/${subjectSlug}/subject` as Route}>
            {isUndergraduate ? "Take an assessment" : "Take a quiz"}
          </Link>
          {stepByStep && (
            <Link className="secondary-action" href={`/workspace/${subjectSlug}` as Route}>
              Work step by step
            </Link>
          )}
        </div>
        {savesForOffline() && <SaveSubject subjectSlug={subjectSlug} subjectId={raw.id} name={subject.name} noun={isUndergraduate ? "module" : "topic"} />}
      </header>

      {isUndergraduate && <CoursePreparing availability={courseAvailability(getContentIndex(), raw.id)} />}
      {isDraftContent(raw.level, raw.provenance) && <DraftBadge />}

      {placementOffer && <PlacementOffer offers={[placementOffer]} />}

      <section className="subject-summary" aria-label={`Your progress in ${subject.name}`}>
        <div className="subject-summary-trail">
          <TopicTrail topics={overview.topics} label={`${subject.name} topics`} />
          {!isUndergraduate && nextLocked && openBefore > 1 ? (
            <p>
              You have {openBefore} topics open. Clear them, with {TOPIC_PRACTICE_UNLOCK_PERCENT}% in each one{"'"}s practice, to open{" "}
              <strong>{nextLocked.name}</strong>.
            </p>
          ) : !isUndergraduate && overview.current && nextLocked ? (
            <p>
              Topics unlock in order. Score {TOPIC_PRACTICE_UNLOCK_PERCENT}% in <strong>{overview.current.name}</strong>
              {"'"}s practice, or work through all of its subtopics, to open <strong>{nextLocked.name}</strong>.
            </p>
          ) : (
            <p>{isUndergraduate ? "Every module is open. Work through them in any order." : "Every topic is open to you."}</p>
          )}
          {canBePlaced && !placementOffer && <PlacementLine slug={subjectSlug} placed={Boolean(profile.placement?.[raw.id]?.result)} />}
        </div>
        <dl className="subject-summary-stats">
          <div>
            <dt>{isUndergraduate ? "Modules" : "Topics cleared"}</dt>
            <dd>
              {isUndergraduate ? overview.topics.length : overview.clearedCount}
              {!isUndergraduate && <span>/{overview.topics.length}</span>}
            </dd>
          </div>
          <div>
            <dt>Mastery</dt>
            <dd>
              {overview.mastery.score}% <span>{subjectStateLabel(overview).toLowerCase()}</span>
            </dd>
          </div>
          <div>
            <dt>Answered</dt>
            <dd>{overview.answeredCount}</dd>
          </div>
        </dl>
      </section>

      <LabsSection labs={getLabsForSubject(raw.id)} state={labStateOf(profile)} place="subject" topics={raw.topics} />
      <ChallengeLinks id={raw.id} name={subject.name} profile={profile} />
      <ConstructionsSection tasks={getConstructionsForSubject(raw.id)} state={profile.constructions} more={{ count: 4, href: `/board/construct/${subjectSlug}` }} />

      <SubjectViewTabs subjectSlug={subjectSlug} current={showMap ? "map" : "outline"} />
      {showMap ? (
        <SubjectMap key={focusTopic ?? "all"} data={subjectMapData(profile, progression, focusTopic)} subjectName={subject.name} asked={shownAs === "list" || shownAs === "map" ? shownAs : undefined} />
      ) : (
        <TopicOutline subjectSlug={subjectSlug} topics={topics} mastery={profile.mastery} placedPast={placedPastIds(profile.placement, profile.mastery)} isUndergraduate={isUndergraduate} />
      )}
    </section>
  );
}

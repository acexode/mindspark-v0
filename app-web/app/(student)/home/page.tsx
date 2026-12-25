import { getSubject } from "@/lib/content/loader";
import { localDate, studyStreak } from "@/lib/domain/student/activity";
import { buildCandidates } from "@/lib/content/navigation";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { placementGuide } from "@/lib/content/placement";
import { recommendNext } from "@/lib/domain/recommendations/recommend";
import { CheckCircle, Fire, Lightning } from "@phosphor-icons/react/dist/ssr";
import { EmptyState } from "@/components/ui/empty-state";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { UndergradDashboard } from "@/features/undergrad/dashboard/undergrad-dashboard";
import { NextUp } from "@/features/home/components/next-up";
import { SubjectRows } from "@/features/home/components/subject-rows";
import { TodayAside } from "@/features/home/components/today-aside";
import { MistakesDueStrip } from "@/features/mistakes/components/mistakes-due-strip";
import { dueMistakeCount } from "@/lib/server/mistakes/view";
import { TodayPlanCard } from "@/features/planner/components/today-plan-card";
import { showWeekPlan } from "@/lib/server/planner/service";
import { WelcomeBackSlot } from "@/features/learning-memory/components/welcome-back-card";
import { welcomeCardFor } from "@/lib/server/learning-memory/welcome";
import { PatternStrip } from "@/features/mistakes/components/patterns/pattern-agenda";
import { agendaFor } from "@/lib/server/misconceptions/service";
import { chainFor, homeRootCause, linksFor } from "@/lib/server/knowledge-graph/service";
import { homeFocus } from "@/lib/domain/recommendations/home-focus";
import { RootCauseCard } from "@/features/knowledge-graph/components/root-cause-card";
import { ClassNotice } from "@/features/classes/components/student/class-notice";
import { noticeOf } from "@/lib/domain/classes/notice";
import { classStudentAccess } from "@/lib/server/classes/access";
import { withoutRunningTest } from "@/lib/server/classes/held-back";
import { countClosedTests } from "@/lib/server/classes/settle";
import { myClasses } from "@/lib/server/classes/sitting";
import { PlacementOffer } from "@/features/placement/components/placement-offer";
import { placementOffers } from "@/lib/server/placement/service";
import { NoticeBoard } from "@/features/notices/components/notice-board";
import { SchoolNews } from "@/features/school-lists/components/school-news";
import { toAgree } from "@/lib/server/school-lists/join";
import { noticesOf } from "@/lib/server/notices/read";
import { newsFor } from "@/lib/server/school-lists/who";
import { IgcsePrompt } from "@/features/home/components/igcse-prompt";
import { igcseEligible } from "@/lib/server/exams/access";
import { HomeworkPrompt } from "@/features/homework/components/homework-prompt";

export const metadata = { title: "Today — Mindspark" };

/** Students are in Nigeria; the server's own clock may not be. */
const todayLabel = () =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" }).format(new Date());

export default async function HomePage() {
  // A class test that has closed since goes into the student's practice first, so everything below already knows about it.
  const classes = await classStudentAccess();
  if (classes.ok) await countClosedTests(classes.profileId);
  const classNotice = classes.ok ? noticeOf(await myClasses(classes.profileId), Date.now()) : null;
  const profile = await readProfileOrDefault();
  const streak = studyStreak(profile.activity, localDate());
  const card = profile.onboarded ? await welcomeCardFor(profile) : null;
  // One card about something to fix, not two: the more urgent of the pattern work and the root cause (home-focus.ts).
  const agenda = agendaFor(profile);
  const cause = profile.onboarded ? homeRootCause(profile) : null;
  const focus = homeFocus(agenda[0]?.kind ?? null, cause !== null);
  const causeTarget = cause ? linksFor(cause.targetId) : null;
  // Pattern work (a check, a fix, a due follow-up) sits with the welcome card on both dashboards.
  const [news, asked, notices] = classes.ok ? await Promise.all([newsFor(classes.profileId), toAgree(classes.profileId), noticesOf(classes.profileId, "student")]) : [[], [], null];
  const schoolNews = (
    <>
      <SchoolNews news={news} toAgree={asked} />
      {notices && <NoticeBoard notices={notices} withEarlier={false} />}
    </>
  );
  const classTest = classNotice && <ClassNotice notice={classNotice} now={Date.now()} />;
  const welcome = (
    <>
      {focus === "pattern" && (
        <PatternStrip
          items={agenda}
          also={cause && causeTarget ? { text: `Something earlier may also be holding up ${cause.targetName}.`, label: "See why", href: causeTarget.stuckHref } : undefined}
        />
      )}
      <WelcomeBackSlot card={card} />
    </>
  );
  const rootCard =
    focus === "root-cause" && cause ? (
      <RootCauseCard
        cause={cause}
        kicker="Something to fix first"
        chain={chainFor(profile, cause)}
        also={agenda.length > 0 ? { text: agenda.length === 1 ? "There is also a pattern to look at." : `There are also ${agenda.length} patterns to look at.`, label: "Patterns tab", href: "/mistakes/patterns" } : undefined}
      />
    ) : null;
  if (profile.educationLevel === "undergraduate") {
    return (
      <UndergradDashboard
        profile={profile}
        welcome={
          <>
            {schoolNews}
            {classTest}
            {welcome}
            {rootCard}
            {profile.onboarded && <HomeworkPrompt level="undergraduate" />}
          </>
        }
      />
    );
  }

  const subjects = profile.selectedSubjectIds
    .map((id) => getSubject(id))
    .filter((s) => s !== null)
    .map((subject) => buildSubjectOverview(subject, profile));

  const unlockedTopicIds = new Set(subjects.flatMap((s) => s.topics.filter((t) => t.status !== "locked").map((t) => t.id)));
  const candidates = buildCandidates(profile.selectedSubjectIds, profile.classLevel).filter((c) =>
    unlockedTopicIds.has(c.topicId),
  );
  const recommendation = recommendNext(candidates, profile.mastery, { ...placementGuide(profile), alreadySuggested: new Set(rootCard && cause ? [cause.subtopicId] : []) });
  const answered = subjects.reduce((sum, s) => sum + s.answeredCount, 0);

  return (
    <section className="page today-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">{todayLabel()}</span>
          <h1>{profile.preferredName ? `Good to see you, ${profile.preferredName}.` : "Good to see you."}</h1>
          <p>One focused session is enough to move forward.</p>
        </div>
        <dl className="header-stats">
          <div className="stat-chip is-streak">
            <Fire size={22} weight="fill" aria-hidden />
            <dt>Streak</dt>
            <dd>
              {streak} {streak === 1 ? "day" : "days"}
            </dd>
          </div>
          <div className="stat-chip is-xp">
            <Lightning size={22} weight="fill" aria-hidden />
            <dt>XP</dt>
            <dd>{profile.xp.toLocaleString("en")}</dd>
          </div>
          <div className="stat-chip is-answered">
            <CheckCircle size={22} weight="fill" aria-hidden />
            <dt>Answered</dt>
            <dd>{answered}</dd>
          </div>
        </dl>
      </header>

      {schoolNews}
      {classTest}
      <MistakesDueStrip due={dueMistakeCount(await withoutRunningTest(profile))} />
      {welcome}

      {subjects.length === 0 ? (
        <EmptyState
          title="Choose your subjects to get started"
          description="Pick the subjects you study and we will build your learning path."
          actionLabel="Browse the library"
          actionHref="/library"
        />
      ) : (
        <div className="today-grid">
          <div className="today-main">
            <PlacementOffer offers={placementOffers(profile, subjects)} />
            {rootCard}
            {recommendation && (
              <NextUp
                recommendation={recommendation}
                subject={subjects.find((s) => recommendation.subtopicId.startsWith(`${s.id}.`)) ?? null}
              />
            )}
            <section className="today-subjects" aria-labelledby="today-subjects-title">
              <h2 id="today-subjects-title">Your subjects</h2>
              <SubjectRows subjects={subjects} />
            </section>
          </div>
          <TodayAside subjects={subjects} casual lead={
              <>
                {igcseEligible(profile) && <IgcsePrompt />}
                <TodayPlanCard plan={(await showWeekPlan(profile)).plan} />
                <HomeworkPrompt level="secondary" />
              </>
            }
          />
        </div>
      )}
    </section>
  );
}

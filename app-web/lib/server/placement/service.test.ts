import { describe, expect, it, vi } from "vitest";
import { getPassage, getQuestionById, getSubjects } from "@/lib/content/loader";
import { visibleSubtopicIds } from "@/lib/content/class-visibility";
import { placementGuide } from "@/lib/content/placement";
import { buildCandidates } from "@/lib/content/navigation";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import type { Subject } from "@/lib/content/schema";
import { recommendNext } from "@/lib/domain/recommendations/recommend";
import type { PlacementAnswer, PlacementOutcome, SubjectPlacement } from "@/lib/domain/placement/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { DEFAULT_ACCESSIBILITY } from "@/lib/domain/student/types";
import { plannerSubjects, weekPlanFor } from "@/lib/server/planner/service";
import { keptSessions } from "@/lib/domain/planner/schedule";
import { currentQuestion, MAX_PASSAGE_WORDS, passageQuestionsFor, placeableSubject, placementOffers, questionFor, questionView, resultView, tracksFor, withAnswer } from "./service";

vi.mock("server-only", () => ({}));

const NOW = new Date("2026-12-23T10:00:00.000Z");
const TODAY = "2026-12-23";
const profileOf = (classLevel: string, over: Partial<StudentProfile> = {}): StudentProfile => ({ ...DEFAULT_STUDENT_PROFILE, accessibilityPreferences: DEFAULT_ACCESSIBILITY, onboarded: true, classLevel, ...over });
const subjects = getSubjects("secondary").filter((s) => placeableSubject(profileOf("JSS3"), s.id));
const cases = subjects.flatMap((subject) => ["JSS2", "JSS3"].map((classLevel) => ({ name: subject.name, subject, classLevel })));

/** Sits a whole check, answering by how many classes back the work is from. */
function take(subject: Subject, classLevel: string, respond: (band: number) => PlacementOutcome, seed = "seed-1"): SubjectPlacement {
  const tracks = tracksFor(subject, classLevel);
  const bands = new Map(tracks.flatMap((t) => t.stops.map((s) => [s.subtopicId, s.band] as const)));
  let entry: SubjectPlacement = { sitting: { seed, classLevel, startedAt: NOW.toISOString(), answers: [] } };
  while (entry.sitting) {
    const { question } = currentQuestion(tracks, entry.sitting)!;
    const outcome = respond(bands.get(question.subtopicId)!);
    const wrong = question.options!.find((o) => o.id !== question.correctOptionId)!.id;
    const optionId = outcome === "not-learnt" ? null : outcome === "right" ? question.correctOptionId! : wrong;
    entry = withAnswer(entry, subject, classLevel, { questionId: question.id, optionId }, NOW);
  }
  return entry;
}
const placed = (subject: Subject, classLevel: string, respond: (band: number) => PlacementOutcome, over: Partial<StudentProfile> = {}) =>
  profileOf(classLevel, { selectedSubjectIds: [subject.id], placement: { [subject.id]: take(subject, classLevel, respond) }, ...over });

const knowsEarlierClasses = (band: number): PlacementOutcome => (band < 0 ? "right" : "not-learnt");

describe("the check on real content", () => {
  it("exists for JSS2 and JSS3 in Mathematics and English, and nobody else", () => {
    expect(subjects.map((s) => s.shortName ?? s.name).length).toBe(2);
    for (const subject of subjects) for (const c of ["JSS1", "SS1", "SS2"]) expect(placeableSubject(profileOf(c), subject.id)).toBeNull();
  });

  it.each(cases)("asks $name $classLevel only questions their class has met, that stand alone or share one short passage, without the key", ({ subject, classLevel }) => {
    const visible = visibleSubtopicIds(subject, classLevel);
    for (const seed of ["a", "b", "c"]) {
      for (const respond of [() => "right", () => "wrong", knowsEarlierClasses] as Array<(b: number) => PlacementOutcome>) {
        const { answers } = take(subject, classLevel, respond, seed).result!;
        expect(new Set(answers.map((a) => a.q)).size).toBe(answers.length);
        expect(answers.length).toBeGreaterThanOrEqual(8);
        expect(answers.length).toBeLessThanOrEqual(12);
        const onPassage = answers.filter((a) => getQuestionById(a.q)!.passageId);
        const passages = [...new Set(onPassage.map((a) => getQuestionById(a.q)!.passageId!))];
        expect(passages.length).toBe(subject.id.endsWith("english") ? 1 : 0);
        if (passages[0]) {
          // Two or three together, never scattered, on something short enough to read once.
          expect(onPassage.length).toBeGreaterThanOrEqual(2);
          expect(onPassage.length).toBeLessThanOrEqual(3);
          const from = answers.indexOf(onPassage[0]!);
          expect(answers.slice(from, from + onPassage.length)).toEqual(onPassage);
          expect(getPassage(passages[0])!.text.split(/\s+/).length).toBeLessThanOrEqual(MAX_PASSAGE_WORDS);
          expect(onPassage.map((a) => a.q)).toEqual(passageQuestionsFor(seed, onPassage[0]!.sub).slice(0, onPassage.length).map((q) => q.id));
        }
        for (const a of answers) {
          expect(visible.has(a.sub)).toBe(true);
          if (onPassage.includes(a)) continue;
          const q = questionFor(seed, a.sub)!;
          expect(q).toMatchObject({ id: a.q, type: "mcq" });
          expect(q.passageId).toBeUndefined();
        }
      }
    }
    const view = questionView(subject, { seed: "a", classLevel, startedAt: "", answers: [] })!;
    expect(JSON.stringify(view)).not.toMatch(/correctOptionId|explanation|distractorRationale|optionMisconceptions/);
    expect(questionView(subject, { seed: "a", classLevel, startedAt: "", answers: [] })).toEqual(view);
  });

  it("sends the passage with its questions, and never their keys", () => {
    const subject = subjects.find((s) => s.id.endsWith("english"))!;
    let sitting = { seed: "a", classLevel: "JSS3", startedAt: NOW.toISOString(), answers: [] as PlacementAnswer[] };
    const seen: string[] = [];
    for (let view = questionView(subject, sitting); view; view = questionView(subject, sitting)) {
      expect(view.passage?.id).toBe(view.question.passageId);
      expect(JSON.stringify(view)).not.toMatch(/correctOptionId|explanation|distractorRationale/);
      if (view.passage) seen.push(view.passage.title);
      sitting = { ...sitting, answers: [...sitting.answers, { q: view.question.id, sub: view.question.subtopicId, outcome: "right" }] };
    }
    expect(seen).toHaveLength(2);
    expect(new Set(seen).size).toBe(1);
  });

  it.each(cases)("starts $name $classLevel somewhere they can go, whatever they answer", ({ subject, classLevel }) => {
    const visible = visibleSubtopicIds(subject, classLevel);
    const outcomes: PlacementOutcome[] = ["right", "wrong", "not-learnt"];
    for (let run = 0; run < 27; run++) {
      const profile = placed(subject, classLevel, (band) => outcomes[Math.floor(run / 3 ** Math.min(2, -band)) % 3]!);
      const view = resultView(profile, subject, TODAY)!;
      const progression = subjectProgression(subject, progressionContextFor(profile));
      expect(profile.placement![subject.id]!.result!.pastSubtopicIds.every((id) => visible.has(id))).toBe(true);
      expect(view.first).not.toBeNull();
      const recommended = recommendNext(
        buildCandidates([subject.id], classLevel).filter((c) => progression.isUnlocked(c.topicId)),
        profile.mastery,
        placementGuide(profile),
      );
      // Home and the result screen always send them to the same lesson, and it is open.
      expect(recommended?.title).toBe(view.first!.name);
      expect(recommended?.href).toBe(view.first!.href);
    }
  });

  it("ignores an answer to another question, a second tap, and an option that is not there", () => {
    const subject = subjects[0]!;
    const entry: SubjectPlacement = { sitting: { seed: "s", classLevel: "JSS3", startedAt: "", answers: [] } };
    const asked = currentQuestion(tracksFor(subject, "JSS3"), entry.sitting!)!.question;
    const after = withAnswer(entry, subject, "JSS3", { questionId: asked.id, optionId: null }, NOW);
    expect(after.sitting?.answers).toHaveLength(1);
    expect(withAnswer(after, subject, "JSS3", { questionId: asked.id, optionId: null }, NOW)).toBe(after);
    expect(withAnswer(entry, subject, "JSS3", { questionId: asked.id, optionId: "z" }, NOW)).toBe(entry);
    expect(withAnswer(entry, subject, "JSS2", { questionId: asked.id, optionId: null }, NOW)).toBe(entry);
  });
});

describe("what follows from a starting point", () => {
  const subject = subjects[0]!;

  it("opens topics and shows them as placed past, never as cleared or mastered", () => {
    const profile = placed(subject, "JSS3", knowsEarlierClasses);
    const overview = buildSubjectOverview(subject, profile);
    expect(overview).toMatchObject({ clearedCount: 0, lockedCount: 0, answeredCount: 0 });
    expect(overview.placedCount).toBeGreaterThan(0);
    expect(overview.mastery.score).toBe(0);
    expect(overview.topics.every((t) => t.practiceBest === null)).toBe(true);
    expect(overview.current?.status).toBe("current");
  });

  it("starting a later topic does not mark the ones before it as cleared", () => {
    const profile = placed(subject, "JSS3", knowsEarlierClasses);
    const last = subjectProgression(subject, progressionContextFor(profile)).items.at(-1)!;
    const sub = last.subtopicIds[0]!;
    const worked = { ...profile, mastery: { [sub]: { subtopicId: sub, score: 15, state: "exploring" as const, evidenceCount: 1, lastPractisedAt: NOW.toISOString() } } };
    expect(buildSubjectOverview(subject, worked).clearedCount).toBe(0);
  });

  it("a topic is cleared by what was left of it", () => {
    const profile = placed(subject, "JSS3", knowsEarlierClasses);
    const past = new Set(profile.placement![subject.id]!.result!.pastSubtopicIds);
    const partway = subjectProgression(subject, progressionContextFor(profile)).items.find((i) => i.subtopicIds.some((id) => past.has(id)) && i.subtopicIds.some((id) => !past.has(id)))!;
    const mastery = Object.fromEntries(partway.subtopicIds.filter((id) => !past.has(id)).map((id) => [id, { subtopicId: id, score: 60, state: "developing" as const, evidenceCount: 6, lastPractisedAt: NOW.toISOString() }]));
    expect(buildSubjectOverview(subject, { ...profile, mastery }).topics.find((t) => t.id === partway.id)?.status).toBe("cleared");
  });

  it("a weak result leaves the usual order alone", () => {
    const profile = placed(subject, "JSS3", () => "not-learnt");
    const before = buildSubjectOverview(subject, profileOf("JSS3"));
    const after = buildSubjectOverview(subject, profile);
    expect(after.topics.map((t) => t.status)).toEqual(before.topics.map((t) => t.status));
  });

  it("moving up keeps what was placed past, brings the new year's lessons in, and offers a fresh check", () => {
    const jss2 = placed(subject, "JSS2", knowsEarlierClasses);
    const jss3 = { ...jss2, classLevel: "JSS3" };
    const past = jss2.placement![subject.id]!.result!.pastSubtopicIds;
    const guide = placementGuide(jss3);
    expect([...guide.placedPast]).toEqual(past);
    expect(placementOffers(jss2, [buildSubjectOverview(subject, jss2)])).toHaveLength(0);
    expect(placementOffers(jss3, [buildSubjectOverview(subject, jss3)])).toMatchObject([{ kind: "offer" }]);
  });

  it("a move to senior school leaves senior work untouched", () => {
    const profile = { ...placed(subject, "JSS3", knowsEarlierClasses), classLevel: "SS1" };
    const plain = buildSubjectOverview(subject, profileOf("SS1"));
    expect(buildSubjectOverview(subject, profile).topics.map((t) => t.status)).toEqual(plain.topics.map((t) => t.status));
  });
});

describe("the planner", () => {
  const subject = subjects[0]!;
  const settings = { examDate: "2027-06-01", subjectExamDates: {}, dayMinutes: [60, 60, 60, 60, 60, 60, 60] as [number, number, number, number, number, number, number], updatedAt: NOW.toISOString() };

  it("keeps today's sessions and plans later days from the new start", () => {
    const before = profileOf("JSS3", { selectedSubjectIds: [subject.id], planner: { settings, marks: {} } });
    const first = weekPlanFor(before, TODAY)!;
    const sessions = keptSessions(first, before.mastery, [])!;
    const shown = first.days.find((d) => d.isToday)!.slots.map((s) => s.key);

    const after: StudentProfile = { ...placed(subject, "JSS3", knowsEarlierClasses), planner: { settings, marks: {}, today: { date: TODAY, sessions } } };
    const plan = weekPlanFor(after, TODAY)!;
    expect(plan.days.find((d) => d.isToday)!.slots.map((s) => s.key)).toEqual(shown);

    const past = new Set(after.placement![subject.id]!.result!.pastSubtopicIds);
    const later = plan.days.filter((d) => d.date > TODAY).flatMap((d) => d.slots);
    expect(later.length).toBeGreaterThan(0);
    expect(later.some((s) => past.has(s.subtopicId))).toBe(false);
    expect(plannerSubjects(after)[0]!.placedPast?.size).toBe(past.size);
    expect(resultView(after, subject, TODAY)!.planTomorrow).toBe(true);
  });
});

import { describe, expect, it, vi } from "vitest";
import { getSubjects } from "@/lib/content/loader";
import { resultOf } from "@/lib/domain/placement/place";
import { DEFAULT_ACCESSIBILITY, DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { placeableSubject, tracksFor } from "@/lib/server/placement/service";
import { subjectMapData } from "@/lib/server/knowledge-graph/subject-map";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { buildReport } from "./view";

vi.mock("server-only", () => ({}));

const base: StudentProfile = { ...DEFAULT_STUDENT_PROFILE, accessibilityPreferences: DEFAULT_ACCESSIBILITY, onboarded: true, classLevel: "JSS3" };
const subject = getSubjects("secondary").find((s) => placeableSubject(base, s.id))!;
const tracks = tracksFor(subject, "JSS3");
const first = tracks[0]!;
const answers = first.stops.slice(0, 1).map((s) => ({ q: `${s.subtopicId}.q001`, sub: s.subtopicId, outcome: "right" as const }));
const placed: StudentProfile = { ...base, selectedSubjectIds: [subject.id], placement: { [subject.id]: { result: resultOf(tracks, answers, "JSS3", "2026-12-23T10:00:00.000Z") } } };

describe("a placed student, on real content", () => {
  it("has the starting point on the report", () => {
    expect(buildReport(placed).startingPoints).toEqual([{ subject: subject.name, lesson: first.stops[1]!.name, fromBeginning: false, at: "2026-12-23T10:00:00.000Z" }]);
    expect(buildReport({ ...placed, placement: undefined }).startingPoints).toEqual([]);
    expect(buildReport({ ...placed, classLevel: "SS2" }).startingPoints).toEqual([]);
  });

  it("sees the lesson placed past on the map until they practise it", () => {
    const id = first.stops[0]!.subtopicId;
    const itemFor = (p: StudentProfile) => subjectMapData(p, subjectProgression(subject, progressionContextFor(p))).list.flatMap((g) => g.items).find((i) => i.id === id);
    expect(itemFor(placed)).toMatchObject({ placedPast: true, started: false, state: "not_started" });
    const practised = { ...placed, mastery: { [id]: { subtopicId: id, score: 12, state: "exploring" as const, evidenceCount: 1, lastPractisedAt: null } } };
    expect(itemFor(practised)).toMatchObject({ placedPast: false, score: 12 });
  });
});

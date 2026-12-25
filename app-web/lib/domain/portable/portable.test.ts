import { describe, expect, it } from "vitest";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import { CURRENT_EXPORT_VERSION, fileNameFor } from "./format";
import { migratePayload } from "./migrate";
import { SUB, v1Payload } from "@/tests/helpers/portable-fixture";
import { oneCard } from "@/tests/helpers/report-card";
import { hasProgress, planRestore, previewOf } from "./restore-plan";

const MANIFEST = { createdAt: "2026-12-20T08:00:00.000Z", appVersion: "0.3.0" };

describe("migratePayload", () => {
  it("accepts a version 1 payload as it is", () => {
    const result = migratePayload(1, v1Payload());
    expect(result.ok && result.payload.profile.preferredName).toBe("Amina");
  });

  it("refuses a newer version, and a payload that fails the schema", () => {
    expect(migratePayload(CURRENT_EXPORT_VERSION + 1, v1Payload())).toEqual({ ok: false, problem: "newer" });
    expect(migratePayload(1, { ...v1Payload(), evidence: [{ k: "answer", at: "nope" }] })).toEqual({ ok: false, problem: "invalid" });
    expect(migratePayload(1, { ...v1Payload(), profile: { ...v1Payload().profile, xp: -5 } })).toEqual({ ok: false, problem: "invalid" });
    expect(migratePayload(1, "a string")).toEqual({ ok: false, problem: "invalid" });
  });

  it("carries a school's report cards (version 9), refuses a forged shape, and marks what is restored as unchecked", () => {
    const card = { schoolId: "s1", sheetId: "sheet-1", card: oneCard(), keptAt: "2026-12-20T08:00:00.000Z" };
    const withCards = (fromSchool: unknown) => ({ ...v1Payload(), profile: { ...v1Payload().profile, termResults: { terms: [], updatedAt: "", fromSchool } } });
    const result = migratePayload(CURRENT_EXPORT_VERSION, withCards([card]));
    if (!result.ok) throw new Error(result.problem);
    expect(planRestore(result.payload, MANIFEST, new Date()).profile.termResults?.fromSchool).toEqual([{ ...card, broughtIn: true }]);
    expect(migratePayload(8, v1Payload()).ok).toBe(true);
    expect(migratePayload(CURRENT_EXPORT_VERSION, withCards([{ ...card, sheetId: "../other" }]))).toEqual({ ok: false, problem: "invalid" });
  });

  it("runs older versions through each step in turn", () => {
    const steps = { 1: (v: unknown) => ({ ...(v as object), renamed: true }), 2: (v: unknown) => v };
    // A pretend version 3 app reading a version 1 file: both steps run, then the (current) schema checks it.
    expect(migratePayload(1, v1Payload(), steps, 3).ok).toBe(true);
    expect(migratePayload(1, v1Payload(), { 2: (v: unknown) => v }, 3)).toEqual({ ok: false, problem: "invalid" });
  });

  it("gives a version 3 file an empty homework list (version 4), and carries a version 4 file's homework", () => {
    const v3 = v1Payload();
    const olderSessions: Partial<typeof v3.sessions> = { ...v3.sessions };
    delete olderSessions.homework;
    const result = migratePayload(3, { ...v3, sessions: olderSessions });
    expect(result.ok && result.payload.sessions.homework).toEqual([]);
    const session = { id: "hw-1", deadline: "2999-12-31T00:00:00.000Z", title: "Simultaneous equations", items: [] };
    const v4 = migratePayload(4, { ...v3, sessions: { ...v3.sessions, homework: [session] } });
    expect(v4.ok && v4.payload.sessions.homework[0]).toMatchObject({ id: "hw-1", title: "Simultaneous equations" });
    expect(v4.ok && planRestore(v4.payload, MANIFEST, new Date()).sessions.homework).toHaveLength(1);
  });

  it("gives a version 9 file no IGCSE papers (version 10), and carries what a version 10 file has", () => {
    const v9 = v1Payload();
    const olderSessions: Partial<typeof v9.sessions> = { ...v9.sessions };
    delete olderSessions["igcse-papers"];
    const older = migratePayload(9, { ...v9, sessions: olderSessions });
    expect(older.ok && older.payload.sessions["igcse-papers"]).toEqual([]);
    const done = { id: "p1", deadline: "2026-12-25T11:00:00.000Z", submittedAt: "2026-12-25T10:50:00.000Z", questionIds: [] };
    const igcse = { startedAt: "2026-12-25T09:00:00.000Z", papers: [{ id: "bad" }], questions: { "sec.x.y.z.w01": { on: "2026-12-25", from: "paper", times: 1, parts: { a: [1, 2] } } } };
    const v10 = migratePayload(10, { ...v9, profile: { ...v9.profile, igcse }, sessions: { ...v9.sessions, "igcse-papers": [done, { id: "p2", deadline: "2026-12-25T13:00:00.000Z", questionIds: [] }] } });
    const plan = v10.ok ? planRestore(v10.payload, MANIFEST, new Date()) : null;
    // A paper still being sat stays behind, and an entry that does not parse is dropped.
    expect(plan?.sessions["igcse-papers"].map((s) => s.id)).toEqual(["p1"]);
    expect(plan?.profile.igcse).toEqual({ ...igcse, papers: [] });
  });

  it("reads a version 5 file with no classes, and never restores version 6's record of them", () => {
    expect(migratePayload(5, v1Payload()).ok).toBe(true);
    const classes = [{ name: "SS2 Gold", teacher: "Mrs Adeyemi", joinedAs: "Ada Obi", tests: [{ title: "Quadratics", subject: "Mathematics", closedAt: "2026-12-20T08:00:00.000Z", right: 7, total: 10 }] }];
    const result = migratePayload(6, { ...v1Payload(), classes });
    expect(result.ok && result.payload.classes).toEqual(classes);
    expect(result.ok && Object.keys(planRestore(result.payload, MANIFEST, new Date()))).not.toContain("classes");
  });

  it("reads a version 6 file with no placement, and carries version 7's, dropping an entry that does not parse", () => {
    const v6 = migratePayload(6, v1Payload());
    expect(v6.ok && v6.payload.profile.placement).toBeUndefined();
    const result = { at: "2026-12-23T10:00:00.000Z", classLevel: "JSS3", answers: [{ q: "q1", sub: SUB, outcome: "right" }], pastSubtopicIds: [SUB], openTopicIds: [] };
    const placement = { "sec.mathematics": { result }, "sec.english": { result: { pastSubtopicIds: "everything" } } };
    const v7 = migratePayload(7, { ...v1Payload(), profile: { ...v1Payload().profile, placement } });
    expect(v7.ok && v7.payload.profile.placement).toEqual({ "sec.mathematics": { result } });
  });

  it("carries the scores of timed drills, and drills from before scores were kept", () => {
    const drills = [{ on: "2026-12-24", subjectId: "sec.physics", seconds: 40, right: 8, of: 10 }, { on: "2026-12-22", subjectId: "sec.physics", seconds: 45 }];
    const result = migratePayload(CURRENT_EXPORT_VERSION, { ...v1Payload(), profile: { ...v1Payload().profile, utme: { drills } } });
    expect(result.ok && result.payload.profile.utme).toEqual({ drills });
  });

  it("carries version 2's results, CGPA target and term scores, and checks them", () => {
    const academics = {
      scaleId: "nigerian-university-5-point",
      semesters: [{ id: "s1", year: 1, semester: 1, results: [{ id: "r1", title: "Calculus I", units: 3, grade: "A" }] }],
      targetCgpa: 4.5,
      updatedAt: "2026-12-21T10:00:00.000Z",
    };
    const termResults = { terms: [{ id: "t1", classLevel: "SS2", term: 1, results: [{ name: "Physics", score: 64 }] }], ssceTargets: { "sec.physics": "B3" }, updatedAt: "2026-12-21T10:00:00.000Z" };
    const result = migratePayload(2, { ...v1Payload(), profile: { ...v1Payload().profile, academics, termResults } });
    expect(result.ok && result.payload.profile.academics?.targetCgpa).toBe(4.5);
    expect(result.ok && result.payload.profile.termResults?.terms[0].results[0].score).toBe(64);
    const forged = { ...academics, semesters: [{ ...academics.semesters[0], results: [{ id: "r1", title: "x", units: 500, grade: "A" }] }] };
    expect(migratePayload(2, { ...v1Payload(), profile: { ...v1Payload().profile, academics: forged } })).toEqual({ ok: false, problem: "invalid" });
  });

  it("carries version 3's misconception statuses, dropping an entry that does not parse", () => {
    const misconceptions = {
      "sec.mathematics.mc.negative-sign-dropped": { status: "confirmed", hits: [{ q: "sec.mathematics.algebra.expressions.q001", on: "2026-12-10" }], since: "2026-12-11", reason: "2 of the 3 check questions went wrong in exactly this way.", nextCheckOn: "2026-12-14", rightInARow: 0 },
      "sec.mathematics.mc.forged": { status: "mastered", hits: [], since: "2026-12-11", reason: "x" },
      "not an id": { status: "confirmed", hits: [], since: "2026-12-11", reason: "x" },
    };
    const result = migratePayload(3, { ...v1Payload(), profile: { ...v1Payload().profile, misconceptions } });
    expect(result.ok && Object.keys(result.payload.profile.misconceptions ?? {})).toEqual(["sec.mathematics.mc.negative-sign-dropped"]);
    // A version 2 file has none, and migrates as it is.
    const v2 = migratePayload(2, v1Payload());
    expect(v2.ok && v2.payload.profile.misconceptions).toBeUndefined();
  });

  it("carries version 3's virtual lab record", () => {
    const labs = { active: {}, attempts: [{ labId: "sec.physics.lab.simple-pendulum", at: "2026-12-21T10:00:00.000Z", seed: 7, percent: 80 }] };
    const result = migratePayload(2, { ...v1Payload(), profile: { ...v1Payload().profile, labs } });
    expect(result.ok && result.payload.profile.labs).toEqual(labs);
  });

  it("carries version 4's challenges, and a version 3 file has none", () => {
    const challenges = { active: {}, attempts: [{ challengeId: "sec.challenge.tiling-a-room", at: "2026-12-22T10:00:00.000Z", percent: 90 }] };
    const result = migratePayload(4, { ...v1Payload(), profile: { ...v1Payload().profile, challenges } });
    expect(result.ok && result.payload.profile.challenges).toEqual(challenges);
    const v3 = migratePayload(3, v1Payload());
    expect(v3.ok && v3.payload.profile.challenges).toBeUndefined();
  });

  it("carries version 4's Arena record, and a version 3 file migrates without one", () => {
    const arena = {
      ratings: { "sec.mathematics": { rating: 1042, games: 3, wins: 2, draws: 0, losses: 1, peak: 1050, lastAt: "2026-12-22T10:00:00.000Z" } },
      bests: {},
      weekly: {},
      recent: [],
    };
    const result = migratePayload(4, { ...v1Payload(), profile: { ...v1Payload().profile, arena } });
    expect(result.ok && result.payload.profile.arena).toEqual(arena);
    const v3 = migratePayload(3, v1Payload());
    expect(v3.ok && v3.payload.profile.arena).toBeUndefined();
  });

  it("drops fields it does not know rather than storing them", () => {
    const result = migratePayload(1, { ...v1Payload(), profile: { ...v1Payload().profile, isTeacher: true } });
    expect(result.ok && "isTeacher" in result.payload.profile).toBe(false);
  });
});

describe("previewOf", () => {
  it("counts answers and lessons from the log, and dates the activity", () => {
    const preview = previewOf(v1Payload(), MANIFEST);
    expect(preview).toMatchObject({ name: "Amina", classLevel: "SS3", answers: 2, lessons: 1, exams: 1, firstDay: "2026-12-01", lastDay: "2026-12-10", exportedAt: MANIFEST.createdAt });
  });

  it("falls back to the daily counts for a profile from before the evidence log", () => {
    expect(previewOf(v1Payload({ evidence: [] }), MANIFEST).answers).toBe(9);
  });
});

describe("hasProgress", () => {
  const fresh: StudentProfile = { ...DEFAULT_STUDENT_PROFILE, preferredName: "Amina", onboarded: true, selectedSubjectIds: ["sec.mathematics"] };
  const none = { learningEvents: 0, materials: 0, sessions: 0 };

  it("treats a new account (settings only) as empty", () => {
    expect(hasProgress({ profile: null, ...none })).toBe(false);
    expect(hasProgress({ profile: fresh, ...none })).toBe(false);
  });

  it("treats answers, mastery, materials, exams or an earlier import as progress", () => {
    expect(hasProgress({ profile: fresh, ...none, learningEvents: 1 })).toBe(true);
    expect(hasProgress({ profile: fresh, ...none, materials: 1 })).toBe(true);
    expect(hasProgress({ profile: { ...fresh, xp: 10 }, ...none })).toBe(true);
    expect(hasProgress({ profile: { ...fresh, imports: [{ at: "x", exportedAt: "y", appVersion: "0.3.0", answers: 0 }] }, ...none })).toBe(true);
  });
});

describe("planRestore", () => {
  const plan = planRestore(v1Payload(), MANIFEST, new Date("2026-12-21T10:00:00.000Z"));

  it("records where the progress came from, on the profile and in the log", () => {
    expect(plan.profile.imports).toEqual([{ at: "2026-12-21T10:00:00.000Z", exportedAt: MANIFEST.createdAt, appVersion: "0.3.0", answers: 2 }]);
    expect(plan.events.at(-1)).toEqual({ k: "import", at: "2026-12-21T10:00:00.000Z", from: MANIFEST.createdAt, events: 3, answers: 2 });
    expect(plan.profile.mastery[SUB]?.score).toBe(64);
  });

  it("keeps a school logo only if it is a small image, as the report's own form does", () => {
    const forged = v1Payload();
    forged.profile.school = { name: "Unity College", logo: "javascript:alert(1)" };
    expect(planRestore(forged, MANIFEST, new Date()).profile.school).toEqual({ name: "Unity College" });
  });

  it("leaves unfinished exam sessions behind and saves the rest oldest first", () => {
    expect(plan.sessions["utme-mocks"].map((s) => s.id)).toEqual(["mock-done"]);
    expect(plan.sessions["teach-back"]).toHaveLength(1);
  });
});

describe("fileNameFor", () => {
  it("names the file after the student and the day, safely", () => {
    expect(fileNameFor("Amina O'Neil", "2026-12-20T08:00:00.000Z")).toBe("mindspark-amina-o-neil-2026-12-20.mindspark");
    expect(fileNameFor("", "2026-12-20T08:00:00.000Z")).toBe("mindspark-progress-2026-12-20.mindspark");
  });
});

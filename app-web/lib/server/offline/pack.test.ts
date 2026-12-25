// @vitest-environment node
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { StudentProfile } from "@/lib/domain/student/types";

vi.mock("server-only", () => ({}));

const { getContentIndex, getLesson, getQuestionById } = await import("@/lib/content/loader");
const { filterSubjectForClass, visibleSubtopicIds } = await import("@/lib/content/class-visibility");
const { DEFAULT_STUDENT_PROFILE, classesFor } = await import("@/lib/domain/student/types");
const { gradePackQuestion, isOfflineType } = await import("@/lib/domain/offline/grade");
const { buildPack, listPacks } = await import("./pack");

vi.setConfig({ testTimeout: 120_000 });

const student = (classLevel: string, extra: Partial<StudentProfile> = {}): StudentProfile => ({ ...DEFAULT_STUDENT_PROFILE, classLevel, onboarded: true, ...extra });
const { subjects } = getContentIndex();
const secondary = subjects.filter((subject) => subject.level === "secondary");
const everyPack = classesFor("secondary").flatMap((classLevel) =>
  secondary.flatMap((subject) => listPacks(subject.id, student(classLevel)).map((entry) => ({ classLevel, subject, entry, pack: buildPack(entry.id, student(classLevel))! }))),
);

describe("a saved topic", () => {
  it("holds the lessons the student's class can open, and no others", () => {
    expect(everyPack.length).toBeGreaterThan(200);
    for (const { classLevel, subject, pack } of everyPack) {
      const visible = visibleSubtopicIds(subject, classLevel);
      for (const id of [...pack.lessons.map((l) => l.subtopicId), ...pack.questions.map((q) => q.subtopicId)]) expect(visible.has(id), `${classLevel} ${id}`).toBe(true);
    }
  });

  it("has every quick check its lessons ask that a device can mark, and every passage", () => {
    for (const { pack } of everyPack) {
      const ids = new Set(pack.questions.map((q) => q.id));
      const checks = pack.lessons.flatMap(({ lesson }) => lesson?.blocks.flatMap((b) => (b.type === "check" ? [b.questionId] : [])) ?? []);
      expect(checks.filter((id) => !ids.has(id) && isOfflineType(getQuestionById(id)?.type ?? ""))).toEqual([]);
      for (const question of pack.questions) if (question.passageId) expect(pack.passages[question.passageId]).toBeDefined();
    }
  });

  it("can be marked on the device: every key it needs is there", () => {
    for (const { pack } of everyPack) {
      for (const question of pack.questions) {
        const given = question.options ? { opt: question.correctOptionId } : { value: String(question.correctValue) };
        expect(gradePackQuestion(question, given).correct, question.id).toBe(true);
      }
    }
  });

  it("never holds what stays on the server: marking phrases and the mistakes behind options", () => {
    const text = JSON.stringify(everyPack.map(({ pack }) => pack));
    expect(text).not.toMatch(/"(teachBack|optionMisconceptions|misconceptionTags|markingGuide|examMeta)"/);
  });

  it("names pictures that exist on our own site", () => {
    const pictures = new Set(everyPack.flatMap(({ pack }) => pack.assets));
    expect(pictures.size).toBeGreaterThan(50);
    for (const src of pictures) expect(existsSync(path.join(process.cwd(), "public", src)), src).toBe(true);
  });

  it("fits its revision card to the class", () => {
    for (const { pack } of everyPack) {
      const lessons = new Set(pack.lessons.map((l) => l.subtopicId));
      for (const section of pack.revision?.sections ?? []) for (const line of "items" in section ? section.items : [section]) expect(lessons.has(line.subtopicId)).toBe(true);
    }
  });

  it("says how big it is, and agrees with the listing", () => {
    for (const { entry, pack } of everyPack) {
      expect(entry.version).toBe(pack.version);
      expect(entry.lessons).toBe(pack.lessons.filter((l) => l.lesson && getLesson(l.subtopicId)).length);
      expect(entry.questions).toBe(pack.questions.length);
      expect(entry.bytes).toBeGreaterThan(200);
    }
    expect(Math.max(...everyPack.map(({ entry }) => entry.bytes))).toBeLessThan(600_000);
  });
});

describe("a locked topic", () => {
  const subject = secondary.map((s) => filterSubjectForClass(s, "SS2")).find((s) => s.topics.length >= 4)!;
  const [one, two, three] = [...subject.topics].sort((a, b) => a.order - b.order);

  it("comes with the topic just before it, so topics open one after another", () => {
    const fresh = student("SS2");
    expect(buildPack(one!.id, fresh)).toMatchObject({ lockedBy: null, passMark: 50 });
    expect(buildPack(two!.id, fresh)?.lockedBy).toEqual({ topicId: one!.id, name: one!.name });
    expect(buildPack(three!.id, fresh)?.lockedBy).toEqual({ topicId: two!.id, name: two!.name });
  });

  it("changes version when it opens, and only then", () => {
    const passed = student("SS2", { topicPracticeBest: { [one!.id]: 60 } });
    expect(buildPack(two!.id, passed)?.lockedBy).toBeNull();
    expect(buildPack(two!.id, passed)?.version).not.toBe(buildPack(two!.id, student("SS2"))?.version);
    expect(buildPack(one!.id, passed)?.version).toBe(buildPack(one!.id, student("SS2"))?.version);
  });

  it("does not exist where nothing locks", () => {
    const university = subjects.find((s) => s.level === "undergraduate" && listPacks(s.id, student("Year1", { educationLevel: "undergraduate" })).length > 1);
    if (!university) return; // a checkout without the real content.db has no undergraduate lessons
    for (const { id } of listPacks(university.id, student("Year1", { educationLevel: "undergraduate" }))) {
      expect(buildPack(id, student("Year1", { educationLevel: "undergraduate" }))).toMatchObject({ lockedBy: null, passMark: null });
    }
  });
});

describe("what is not the student's", () => {
  it("is not found: another level, an unknown topic, a class's later work", () => {
    const topic = secondary[0]!.topics[0]!;
    expect(buildPack(topic.id, student("Year1", { educationLevel: "undergraduate" }))).toBeNull();
    expect(buildPack("sec.nothing.here", student("SS2"))).toBeNull();
    expect(buildPack("constructor", student("SS2"))).toBeNull();
    const later = secondary.flatMap((s) => s.topics).find((t) => !everyPack.some((p) => p.classLevel === "JSS1" && p.entry.id === t.id))!;
    expect(buildPack(later.id, student("JSS1"))).toBeNull();
  });
});

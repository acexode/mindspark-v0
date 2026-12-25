import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ClassMember, ClassRoom, ClassTest, Teacher, TestAttempt } from "@/lib/domain/classes/types";
import type { ClassRepo } from "./class-repo";

/**
 * File mode: `classes.json` for everything but attempts, which are written every few seconds during a test and so have a
 * file per test in `class-attempts/`. One process owns the folder, and each read, change and write below runs with no
 * `await` in between, so nothing can slip into the middle.
 */
interface Doc {
  teachers: Record<string, Teacher>;
  classes: ClassRoom[];
  members: ClassMember[];
  tests: ClassTest[];
}
type Attempts = Record<string, TestAttempt>;

const SAFE_ID = /^[A-Za-z0-9-]+$/;

function readJson<T>(file: string, empty: T): T {
  if (!existsSync(file)) return empty;
  try {
    return JSON.parse(readFileSync(file, "utf-8")) as T;
  } catch {
    return empty;
  }
}

/** Everything in the files, for copying it into a database (`npm run db:import-dev`). Reads only. */
export function readAllClasses(dataDir: () => string) {
  const doc = readJson<Partial<Doc>>(path.join(dataDir(), "classes.json"), {});
  return {
    teachers: Object.values(doc.teachers ?? {}),
    classes: doc.classes ?? [],
    members: doc.members ?? [],
    tests: doc.tests ?? [],
    attemptsFor: (testId: string): TestAttempt[] => (SAFE_ID.test(testId) ? Object.values(readJson<Attempts>(path.join(dataDir(), "class-attempts", `${testId}.json`), {})) : []),
  };
}

export function createFileClassRepo(dataDir: () => string): ClassRepo {
  const docFile = () => path.join(dataDir(), "classes.json");
  const read = (): Doc => readJson<Doc>(docFile(), { teachers: {}, classes: [], members: [], tests: [] });
  const write = (doc: Doc) => {
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(docFile(), `${JSON.stringify(doc)}\n`, { mode: 0o600 });
  };

  const attemptsDir = () => path.join(dataDir(), "class-attempts");
  const attemptsFile = (testId: string) => {
    if (!SAFE_ID.test(testId)) throw new Error("Invalid test id");
    return path.join(attemptsDir(), `${testId}.json`);
  };
  const readAttempts = (testId: string): Attempts => (SAFE_ID.test(testId) ? readJson<Attempts>(attemptsFile(testId), {}) : {});
  const writeAttempts = (testId: string, all: Attempts) => {
    mkdirSync(attemptsDir(), { recursive: true });
    writeFileSync(attemptsFile(testId), `${JSON.stringify(all)}\n`, { mode: 0o600 });
  };
  const testIds = () => (existsSync(attemptsDir()) ? readdirSync(attemptsDir()).map((f) => f.replace(/\.json$/, "")) : []);

  const dropTests = (doc: Doc, gone: (t: ClassTest) => boolean) => {
    for (const test of doc.tests.filter(gone)) rmSync(attemptsFile(test.id), { force: true });
    doc.tests = doc.tests.filter((t) => !gone(t));
  };
  const dropClasses = (doc: Doc, gone: (c: ClassRoom) => boolean) => {
    const ids = new Set(doc.classes.filter(gone).map((c) => c.id));
    doc.classes = doc.classes.filter((c) => !ids.has(c.id));
    doc.members = doc.members.filter((m) => !ids.has(m.classId));
    dropTests(doc, (t) => ids.has(t.classId));
  };

  return {
    getTeacher: async (id) => read().teachers[id] ?? null,
    putTeacher: async (teacher) => {
      const doc = read();
      doc.teachers[teacher.id] = teacher;
      write(doc);
    },
    removeTeacher: async (id) => {
      const doc = read();
      if (!doc.teachers[id] && !doc.classes.some((c) => c.teacherId === id)) return;
      delete doc.teachers[id];
      dropClasses(doc, (c) => c.teacherId === id); // schools need the database, so every class here is a teacher's own
      write(doc);
    },

    insertClass: async (room) => {
      const doc = read();
      if (doc.classes.some((c) => c.code === room.code)) return false;
      doc.classes.push(room);
      write(doc);
      return true;
    },
    getClass: async (id) => read().classes.find((c) => c.id === id) ?? null,
    getClasses: async (ids) => read().classes.filter((c) => ids.includes(c.id)),
    classByCode: async (code) => read().classes.find((c) => c.code === code) ?? null,
    classesOf: async (teacherId) => read().classes.filter((c) => c.teacherId === teacherId),
    updateClass: async (id, change) => {
      const doc = read();
      const at = doc.classes.findIndex((c) => c.id === id);
      if (at === -1) return false;
      const next = change(doc.classes[at]!);
      if (doc.classes.some((c, i) => i !== at && c.code === next.code)) return false;
      doc.classes[at] = next;
      write(doc);
      return true;
    },
    removeClass: async (id) => {
      const doc = read();
      dropClasses(doc, (c) => c.id === id);
      write(doc);
    },

    addMember: async (member, max) => {
      const doc = read();
      const inClass = doc.members.filter((m) => m.classId === member.classId);
      if (inClass.length >= max || inClass.some((m) => m.profileId === member.profileId) || !doc.classes.some((c) => c.id === member.classId)) return false;
      doc.members.push(member);
      write(doc);
      return true;
    },
    membersOf: async (classIds) => read().members.filter((m) => classIds.includes(m.classId)),
    membershipsOf: async (profileId) => read().members.filter((m) => m.profileId === profileId),
    removeMember: async (classId, by) => {
      const doc = read();
      const kept = doc.members.filter((m) => m.classId !== classId || ("profileId" in by ? m.profileId !== by.profileId : m.id !== by.memberId));
      if (kept.length === doc.members.length) return false;
      write({ ...doc, members: kept });
      return true;
    },

    insertTest: async (test) => {
      const doc = read();
      doc.tests.push(test);
      write(doc);
    },
    getTest: async (id) => read().tests.find((t) => t.id === id) ?? null,
    testsOf: async (classIds) => read().tests.filter((t) => classIds.includes(t.classId)),
    changeTest: async (id, fn) => {
      const doc = read();
      const at = doc.tests.findIndex((t) => t.id === id);
      const out = fn(doc.tests[at] ?? null);
      if (out.write && at >= 0) {
        doc.tests[at] = out.write;
        write(doc);
      }
      return out.result;
    },
    removeTest: async (id) => {
      const doc = read();
      dropTests(doc, (t) => t.id === id);
      write(doc);
    },

    startAttempt: async (testId, fn) => {
      const all = readAttempts(testId);
      const { result, write: attempt } = fn(read().tests.find((t) => t.id === testId) ?? null);
      if (attempt && !all[attempt.profileId]) writeAttempts(testId, { ...all, [attempt.profileId]: attempt });
      return result;
    },
    getAttempt: async (testId, profileId) => readAttempts(testId)[profileId] ?? null,
    attemptsFor: async (ids) => ids.flatMap((id) => Object.values(readAttempts(id))),
    attemptsBy: async (profileId) => testIds().flatMap((id) => readAttempts(id)[profileId] ?? []),
    changeAttempt: async (testId, profileId, fn) => {
      const all = readAttempts(testId);
      const out = fn(all[profileId] ?? null, read().tests.find((t) => t.id === testId) ?? null);
      if (out.write && all[profileId]) writeAttempts(testId, { ...all, [profileId]: out.write });
      return out.result;
    },
    changeSittings: async (testId, fn) => {
      const doc = read();
      const at = doc.tests.findIndex((t) => t.id === testId);
      const all = readAttempts(testId);
      const out = fn(doc.tests[at] ?? null, Object.values(all));
      if (at === -1) return out.result;
      if (out.attempts?.length) writeAttempts(testId, { ...all, ...Object.fromEntries(out.attempts.map((a) => [a.profileId, a])) });
      if (out.test) {
        doc.tests[at] = out.test;
        write(doc);
      }
      return out.result;
    },

    removeStudent: async (profileId) => {
      const doc = read();
      const timed = doc.tests.filter((t) => t.extra?.people[profileId]);
      for (const test of timed) delete test.extra!.people[profileId];
      if (timed.length > 0 || doc.members.some((m) => m.profileId === profileId)) write({ ...doc, members: doc.members.filter((m) => m.profileId !== profileId) });
      for (const id of testIds()) {
        const all = readAttempts(id);
        if (!all[profileId]) continue;
        delete all[profileId];
        writeAttempts(id, all);
      }
    },
  };
}

// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getQuestions } from "@/lib/content/loader";
import type { ClassTest, TestAttempt } from "@/lib/domain/classes/types";
import { classRepo } from "@/lib/server/classes/store";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const { schoolAccess } = await import("@/lib/server/schools/access");
const { syncClass } = await import("@/lib/server/schools/rooms");
const { sheetAccess } = await import("./access");
const { currentSheets, saveSchemes, schemesView } = await import("./sheets");
const { testsToUse } = await import("./from-test");

const HOUR = 3_600_000;
const SUBTOPIC = "sec.mathematics.algebra.linear-equations";
const at = (ms: number) => new Date(ms).toISOString();

/** A class test's marks may fill a column: the right students, only once the results are out, only for who may see them. */
describe("filling marks from a class test", () => {
  useStoreMode("db");
  let head: Person, colleague: Person, ada: Person, private_: Person;
  let made: Awaited<ReturnType<typeof makeSchool>>;
  let sheetId: string, privateId: string, roomId: string;
  let now: number;
  let ids: string[];

  const pass = async (who: Person, subject: string) => {
    await who.enter();
    return sheetAccess(sheetId, "marks", subject);
  };
  const set = async (title: string, closes: number, sat: Record<string, number>, extra?: ClassTest["extra"]) => {
    const test: ClassTest = { id: crypto.randomUUID(), classId: roomId, title, subjectId: "sec.mathematics", subtopicIds: [SUBTOPIC], questionIds: ids, replaced: [], status: "set", minutes: 30, opensAt: at(now - 3 * HOUR), closesAt: at(closes), createdAt: at(now - 3 * HOUR), ...(extra ? { extra } : {}) };
    await classRepo().insertTest(test);
    for (const [profileId, right] of Object.entries(sat)) {
      const write: TestAttempt = { testId: test.id, classId: roomId, profileId, paper: ids.map((questionId) => ({ questionId, options: ["a", "b", "c", "d"] })), startedAt: at(now - 3 * HOUR), deadline: at(now - 2.5 * HOUR), answers: {}, flagged: [], submittedAt: at(now - 2.6 * HOUR), endedBy: "student", marks: Object.fromEntries(ids.map((id, i) => [id, i < right])) };
      await classRepo().startAttempt(test.id, () => ({ result: null, write }));
    }
    return test.id;
  };

  beforeAll(async () => {
    [head, colleague, ada, private_] = [await adult("Mrs Adeyemi"), await adult("Miss Eze"), await student("Ada"), await student("Bisi")];
    made = await makeSchool("Unity College", head);
    const { repo, klass, listed } = made;
    const agreedAt = at(Date.now() - 48 * HOUR);
    const more = await repo.addStudents([{ classId: klass.id, name: "Bisi Bello", admissionNo: "002" }, { classId: klass.id, name: "Chidi Eze", admissionNo: "003" }]);
    if (more === "taken") throw new Error("taken");
    privateId = more[0]!.id;
    await repo.changeStudent(listed.id, { profileId: ada.id, agreedAt });
    await repo.changeStudent(privateId, { profileId: private_.id, agreedAt: null }); // has an account, hasn't agreed to share
    const eze = await repo.addStaff({ profileId: colleague.id, name: colleague.name, admin: false });
    await repo.setTeaching({ classId: klass.id, subjectKey: "yoruba", staffId: eze.id });
    await syncClass(repo, klass.id);
    roomId = (await repo.teaching({ classId: klass.id })).find((t) => t.subjectKey === "maths")!.roomId!;
    await head.enter();
    const admin = await schoolAccess(made.school.id, "admin");
    if (!admin.ok) throw new Error("no way in");
    await saveSchemes(admin, (await schemesView(admin)).schemes);
    await repo.changeSchool({ calendar: { year: "2026/2027", term: 0, startsOn: "2026-09-14", endsOn: "2026-12-18" } });
    const again = await schoolAccess(made.school.id, "admin");
    if (!again.ok) throw new Error("no way in");
    sheetId = (await currentSheets(again, [klass]))[0]!.id;
    now = Date.now();
    ids = getQuestions(SUBTOPIC).filter((q) => q.type === "mcq").slice(0, 10).map((q) => q.id);
  });

  it("gives the scores of a closed test by the class list, and leaves out whoever has not agreed to share", async () => {
    await set("Week 6 test", now - HOUR, { [ada.id]: 7, [private_.id]: 9 });
    await set("Nobody sat this", now - HOUR, {});
    await set("Still open", now + HOUR, { [ada.id]: 3 });
    await set("Results held back", now - HOUR, { [ada.id]: 4 }, { times: 1, minutes: 0, people: {}, resultsHeldUntil: at(now + HOUR) });
    const door = await pass(head, "maths");
    if (!door.ok) throw new Error("no way in");
    const tests = await testsToUse(door, "maths", now);
    expect(tests.map((t) => [t.title, t.outOf, t.right])).toEqual([["Week 6 test", 10, { [made.listed.id]: 7 }]]);
    expect(JSON.stringify(tests)).not.toContain(privateId);
  });

  it("offers nothing for a subject without tests, or to someone who doesn't teach it", async () => {
    const door = await pass(colleague, "yoruba");
    if (!door.ok) throw new Error("no way in");
    expect(await testsToUse(door, "yoruba", now)).toEqual([]);
    expect(await testsToUse(door, "maths", now)).toEqual([]);
    expect((await pass(colleague, "maths")).ok).toBe(false);
  });
});

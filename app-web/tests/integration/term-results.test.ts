// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { linkGuardian } from "@/lib/server/adults/guardians";
import { childFor } from "@/lib/server/adults/child";
import { readProfileById } from "@/lib/server/profile/store";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const { schoolAccess } = await import("@/lib/server/schools/access");
const { sheetAccess } = await import("@/lib/server/school-results/access");
const { currentSheets, saveSchemes, schemesView } = await import("@/lib/server/school-results/sheets");
const { handIn, saveMarks } = await import("@/lib/server/school-results/marks");
const { saveNotes } = await import("@/lib/server/school-results/notes");
const { approve, publish } = await import("@/lib/server/school-results/publish");
const { correctResult, lookAtCorrection } = await import("@/lib/server/school-results/corrections");
const { attendanceOf } = await import("@/lib/server/school-days/mine");
const { cardsForParent, cardsOf } = await import("@/lib/server/school-cards/mine");
const { toPrint } = await import("@/lib/server/school-cards/print");
const { listAccess } = await import("@/lib/server/school-lists/access");
const { markLeft } = await import("@/lib/server/school-lists/moves");

const can = <T extends { ok: boolean }>(pass: T) => {
  if (!pass.ok) throw new Error(`refused: ${JSON.stringify(pass)}`);
  return pass as Extract<T, { ok: true }>;
};

/** Round 18's parts were built apart. This follows one mark through all of them, with nothing made by hand in between. */
describe("a term's results, from the teacher's mark to the parent's phone", () => {
  useStoreMode("db");
  let head: Person, ada: Person, mum: Person;
  let made: Awaited<ReturnType<typeof makeSchool>>;
  let sheetId: string, parts: string[];
  const asHead = async () => {
    await head.enter();
    return can(await sheetAccess(sheetId, "decide"));
  };
  const parentReads = async () => (await cardsForParent((await childFor(ada.id))!, { shares: null }))!;

  beforeAll(async () => {
    [head, ada, mum] = [await adult("Mrs Adeyemi"), await student("Ada"), await adult("Mrs Obi")];
    made = await makeSchool("Unity College", head);
    const { repo, klass, listed, staff } = made;
    const agreedAt = new Date().toISOString();
    await repo.changeStudent(listed.id, { profileId: ada.id, agreedAt });
    await repo.addStudents([{ classId: klass.id, name: "Bisi Bello", admissionNo: "002" }]);
    await linkGuardian({ adultId: mum.id, childId: ada.id, via: "school", shares: null, consent: { at: agreedAt, noticeVersion: "test" } });
    await repo.changeSchool({ calendar: { year: "2026/2027", term: 0, startsOn: "2026-09-14", endsOn: "2026-12-18" } });
    for (const [day, mark] of [["2026-10-05", null], ["2026-10-06", "absent"], ["2026-10-07", "late"]] as const)
      await repo.putRegister({ classId: klass.id, day, marks: mark ? { [listed.id]: mark } : {}, takenBy: staff.id });
    await head.enter();
    const pass = can(await schoolAccess(made.school.id, "admin"));
    await saveSchemes(pass, (await schemesView(pass)).schemes);
    const [sheet] = await currentSheets(can(await schoolAccess(made.school.id, "admin")), [klass]);
    sheetId = sheet!.id;
    parts = sheet!.scheme.parts.map((p) => p.key);
  });

  it("nobody outside the school sees anything until it is published", async () => {
    const pass = await asHead();
    const students = await made.repo.students({ classId: made.klass.id });
    for (const subject of ["maths", "yoruba"]) {
      const cells = students.flatMap((s, i) => [12 + i, 14, 40 - i * 5].map((now, k) => ({ studentId: s.id, partKey: parts[k]!, was: null, now })));
      can(await saveMarks(pass, subject, cells));
      can(await handIn(pass, subject, []));
    }
    can(await saveNotes(pass, [{ studentId: made.listed.id, teacherComment: "Reads every day." }]));
    can(await approve(pass, { nextTermStarts: "2027-01-11", leaveOff: [] }));
    expect(await parentReads()).toEqual([]);
    expect((await toPrint(pass, sheetId))?.cards ?? []).toEqual([]);
    expect(await publish(await asHead())).toEqual({ ok: true, cards: 2 });
  });

  it("then the parent, the student and the printed sheet say the same, attendance included", async () => {
    const [card] = await parentReads();
    expect(card!.card.attendance).toMatchObject({ absent: 1, late: 1 });
    expect(card!.card.subjects.find((s) => s.key === "maths")).toMatchObject({ total: 66 });
    expect(card!.card.teacherComment?.text).toBe("Reads every day.");
    expect((await cardsOf(ada.id, (await readProfileById(ada.id))!)).map((c) => c.card)).toEqual([card!.card]);
    const printed = (await toPrint(await asHead(), sheetId))!.cards;
    expect(printed).toHaveLength(2);
    expect(JSON.stringify(printed)).toContain(JSON.stringify(card!.card));
    const [days] = await attendanceOf(ada.id, "Ada");
    expect(JSON.stringify(days)).toContain("2026-10-06");
  });

  it("a correction reaches the parent, and the student keeps a copy after leaving", async () => {
    const pass = await asHead();
    const was = (await parentReads())[0]!.card.subjects.find((s) => s.key === "maths")!.marks;
    const sent = { studentId: made.listed.id, subjectKey: "maths", was, marks: { ...was, [parts[2]!]: 50 } };
    const look = can(await lookAtCorrection(pass, sent));
    can(await correctResult(pass, sent, look.plan.others));
    const [after] = await parentReads();
    expect(after!.card.subjects.find((s) => s.key === "maths")).toMatchObject({ total: 76 });
    expect(after!.card.corrections).toHaveLength(1);
    const list = can(await listAccess(made.school.id));
    const row = (await made.repo.students({ classId: made.klass.id })).find((s) => s.id === made.listed.id)!;
    can(await markLeft(list, row));
    expect((await cardsOf(ada.id, (await readProfileById(ada.id))!)).map((c) => c.card)).toEqual([after!.card]);
  });
});

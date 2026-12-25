// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CURRENT_EXPORT_VERSION } from "@/lib/domain/portable/format";
import { migratePayload } from "@/lib/domain/portable/migrate";
import { planRestore } from "@/lib/domain/portable/restore-plan";
import type { ReportCard, ResultScheme } from "@/lib/domain/school-results/types";
import { BANDS, classCards, oneCard, THREE_PARTS } from "@/tests/helpers/report-card";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const { parentAccess } = await import("@/lib/server/adults/access");
const { linkGuardian } = await import("@/lib/server/adults/guardians");
const { deleteEverything } = await import("@/lib/server/erasure");
const { collectForParent } = await import("@/lib/server/family/export");
const { childReport } = await import("@/lib/server/family/view");
const { collectExport } = await import("@/lib/server/portable/transfer");
const { readProfileById, updateProfileById } = await import("@/lib/server/profile/store");
const { joinSchool } = await import("@/lib/server/school-lists/join");
const { createInvite } = await import("@/lib/server/schools/invites");
const { cardsForParent, cardsOf, faceOf, topicsBehind } = await import("./mine");
const { toPrint } = await import("./print");
const { myOwnCards } = await import("./student");

const SCHEME: ResultScheme = { id: "s", name: "Senior", levels: ["SS2"], parts: THREE_PARTS, bands: BANDS, positions: false, comparisons: false, ratings: [] };
type Made = Awaited<ReturnType<typeof makeSchool>>;

/** A card for one student, published unless told otherwise. */
async function publish({ repo, klass, listed }: Made, card: ReportCard, status: "published" | "approved" = "published", studentId = listed.id): Promise<string> {
  const sheet = await repo.openSheet({ classId: klass.id, year: card.year, term: card.term, scheme: SCHEME });
  await repo.putCards(sheet.id, [{ studentId, card }]);
  await repo.changeSheet(sheet.id, { status, publishedAt: card.publishedAt });
  return sheet.id;
}
const cardsNow = async (id: string) => cardsOf(id, (await readProfileById(id))!);

describe("a school's report cards", () => {
  useStoreMode("db");
  let unity: Made, crescent: Made, ada: Person, mum: Person, other: Person, first = "", second = "";
  const childOf = async (childId: string) => {
    const access = await parentAccess(childId);
    if (!access.ok) throw new Error(access.message);
    return access;
  };

  beforeAll(async () => {
    unity = await makeSchool("Unity College", await adult("Mrs Adeyemi"));
    crescent = await makeSchool("Crescent Academy", await adult("Mr Bello"));
    ada = await student("Ada");
    other = await student("Musa");
    await updateProfileById(ada.id, (p) => ({ ...p, classLevel: "SS2" }));
    await unity.repo.changeStudent(unity.listed.id, { profileId: ada.id, agreedAt: new Date().toISOString() });
    mum = await adult("Mrs Obi"); // signed in from here on
    await linkGuardian({ adultId: mum.id, childId: ada.id, via: "child", shares: null, consent: null });
    first = await publish(unity, oneCard({ term: 0, school: { name: "Unity College", town: "Kano", region: "Kano" } }));
    second = await publish(unity, oneCard({ term: 1 }), "approved");
  });

  it("nobody reads one that isn't published: not the student, not the parent, not in a file, not on paper", async () => {
    expect((await cardsNow(ada.id)).map((c) => c.sheetId)).toEqual([first]);
    const { child, link } = await childOf(ada.id);
    expect((await cardsForParent(child, link))!.map((c) => c.sheetId)).toEqual([first]);
    expect(JSON.stringify([await collectExport(ada.id), await collectForParent(child)])).not.toContain(second);
    expect(await toPrint(unity, second)).toMatchObject({ className: "SS2 Gold", termName: "Second term", cards: [] });
  });

  it("a parent reads only their own child's, and only where the child's sight allows it", async () => {
    expect(await parentAccess(other.id)).toMatchObject({ ok: false, reason: "not-found" });
    const { child, link } = await childOf(ada.id);
    const atUniversity = { ...child, profile: { ...child.profile, educationLevel: "undergraduate" as const } };
    expect(await cardsForParent(atUniversity, { ...link, shares: { studyDays: true, results: true, report: true } })).toBeNull();
  });

  it("the student reads their own; a parent's account has none", async () => {
    expect(await myOwnCards()).toBeNull();
    await ada.enter();
    expect((await myOwnCards())!.cards.map((c) => c.sheetId)).toEqual([first]);
    await mum.enter();
  });

  it("prints for its own school only, in the order of the class list", async () => {
    const more = await unity.repo.addStudents([{ classId: unity.klass.id, name: "Zubair Musa", admissionNo: "2" }, { classId: unity.klass.id, name: "Aaron Bala", admissionNo: "3" }]);
    if (more === "taken") throw new Error("taken");
    await unity.repo.putCards(first, classCards(more.map((s) => s.name)).map((card, i) => ({ studentId: more[i]!.id, card })));
    expect((await toPrint(unity, first))!.cards.map((c) => c.card.student.name)).toEqual(["Aaron Bala", "Ada Obi", "Zubair Musa"]);
    expect(await toPrint(crescent, first)).toBeNull();
    expect(await toPrint(unity, "nothing")).toBeNull();
  });

  it("gives topics from today's answers, with a lesson this class can open, and keeps none of it on the card", async () => {
    const card = oneCard({ marks: { "Ada Obi": { maths: { t1: 5, t2: 5, exam: 20 } } } });
    const weak = "sec.mathematics.algebra.linear-equations";
    const at = "2026-12-20T10:00:00.000Z";
    const profile = { ...(await readProfileById(ada.id))!, mastery: { [weak]: { subtopicId: weak, score: 20, state: "exploring" as const, evidenceCount: 6, lastPractisedAt: at } } };
    expect(topicsBehind(card, profile)).toMatchObject([{ subject: "Mathematics", total: 30, topics: [{ id: weak, href: "/learn/mathematics/algebra/linear-equations" }] }]);
    expect(topicsBehind(card, { ...profile, mastery: { [weak]: { ...profile.mastery[weak]!, evidenceCount: 1 } } })).toEqual([]);
    expect(JSON.stringify(await unity.repo.cards(first))).not.toContain(weak);
  });

  it("the progress report names the school, above anything typed for the same term", async () => {
    await updateProfileById(ada.id, (p) => ({ ...p, termResults: { terms: [{ id: "t", classLevel: "SS2", term: 1, results: [{ name: "Physics", score: 99 }] }], updatedAt: "" } }));
    const { child, link } = await childOf(ada.id);
    expect((await childReport(child, link))!.data.schoolResults).toBe(`SS2 First term average ${(await cardsNow(ada.id))[0]!.card.average}%, published by Unity College.`);
  });

  it("the file carries them, and marks them as unchecked when brought in", async () => {
    const collected = migratePayload(CURRENT_EXPORT_VERSION, await collectExport(ada.id));
    if (!collected.ok) throw new Error(collected.problem);
    expect(collected.payload.profile.termResults?.fromSchool).toMatchObject([{ sheetId: first, schoolId: unity.school.id }]);
    expect((await readProfileById(ada.id))!.termResults?.fromSchool).toBeUndefined(); // reading changed nothing
    const { profile } = planRestore(collected.payload, { createdAt: "2026-12-20T08:00:00.000Z", appVersion: "1" }, new Date());
    const [card] = await cardsOf(other.id, profile);
    expect(card).toMatchObject({ sheetId: first, broughtIn: true });
    expect(await cardsForParent({ id: other.id, profile }, { shares: null })).toEqual([]);
    expect((await faceOf(card!)).logo).toBeNull();
  });

  it("stays with the student who changes school, as it was, and with the old school too", async () => {
    await unity.repo.changeSchool({ logo: "data:image/png;base64,AAAA" });
    const before = (await cardsNow(ada.id))[0]!.card;
    const { code } = await createInvite({ grant: { kind: "student", studentId: crescent.listed.id }, createdBy: "t", schoolId: crescent.school.id });
    expect(await joinSchool(ada.id, (await readProfileById(ada.id))!, code)).toMatchObject({ ok: true });

    expect((await unity.repo.studentById(unity.listed.id))!.profileId).toBeNull();
    expect((await unity.repo.cards(first)).find((c) => c.studentId === unity.listed.id)!.card).toEqual(before);
    const kept = await cardsNow(ada.id);
    expect(kept).toEqual([{ schoolId: unity.school.id, sheetId: first, card: before, broughtIn: false }]);
    expect((await faceOf(kept[0]!)).logo).toBe("data:image/png;base64,AAAA");
    const { child, link } = await childOf(ada.id);
    expect((await cardsForParent(child, link))!.map((c) => c.sheetId)).toEqual([first]);

    // What the old school publishes afterwards is no longer theirs to see.
    await unity.repo.changeSheet(second, { status: "published" });
    const third = await publish(crescent, oneCard({ term: 1, school: { name: "Crescent Academy", town: "Zaria", region: "Kaduna" } }));
    expect((await cardsNow(ada.id)).map((c) => c.sheetId)).toEqual([third, first]);
  });

  it("deleting the account leaves the school's card, pointing at nobody", async () => {
    await deleteEverything(ada.id);
    expect(await readProfileById(ada.id)).toBeNull();
    expect(await cardsOf(ada.id, {})).toEqual([]);
    expect((await crescent.repo.studentById(crescent.listed.id))!.profileId).toBeNull();
    const [row] = await crescent.repo.cards((await crescent.repo.sheets())[0]!.id);
    expect(row!.card!.student.name).toBe("Ada Obi");
    expect(JSON.stringify(row)).not.toContain(ada.id);
    expect(await parentAccess(ada.id)).toMatchObject({ ok: false, reason: "not-found" });
  });
});

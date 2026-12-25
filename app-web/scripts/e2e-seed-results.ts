/**
 * A school for the results journey (tests/e2e/schools/results.spec.ts): Harmony Academy, its own people, one class of 30 with
 * 12 subjects. It hasn't said how it marks, and no mark is on any sheet: the journey does both.
 * E2E_SEED_FULL=1 also says how it marks and fills the sheets, for looking at the pages: two classes are ready, and in the
 * first Physics is empty, two exam marks are missing in Mathematics and Yoruba isn't handed in.
 */
import { getPrivacyNotice } from "../lib/content/legal";
import { getCountry } from "../lib/content/countries";
import { usualSchemes } from "../lib/domain/school-results/scheme";
import type { Marks } from "../lib/domain/school-results/types";
import { todayIn } from "../lib/domain/schools/calendar";
import type { SchoolSubject } from "../lib/domain/schools/types";
import { createAccountFor } from "../lib/server/auth";
import { classRepo } from "../lib/server/classes/store";
import { closeDb, getDb } from "../lib/server/db/client";
import { storeMode } from "../lib/server/db/config";
import { authUsers } from "../lib/server/db/schema";
import { decideSchool, forSchool, insertSchool } from "../lib/server/schools/repo";
import { syncSchool } from "../lib/server/schools/rooms";
import { eq } from "drizzle-orm";

const PASSWORD = process.env.E2E_PEOPLE_PASSWORD ?? "";
const FULL = Boolean(process.env.E2E_SEED_FULL);
const DAY = 86_400_000;
const consent = { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version };
const SUBJECTS: SchoolSubject[] = [
  { key: "english", name: "English", subjectId: "sec.english" },
  { key: "maths", name: "Mathematics", subjectId: "sec.mathematics" },
  { key: "biology", name: "Biology", subjectId: "sec.biology" },
  { key: "chemistry", name: "Chemistry", subjectId: "sec.chemistry" },
  { key: "physics", name: "Physics", subjectId: "sec.physics" },
  ...["Geography", "Economics", "Civic Education", "Computer Studies", "Agricultural Science", "Yoruba", "Further Mathematics"].map((name) => ({ key: name.toLowerCase().replace(/ /g, "-"), name })),
];
const FIRST = ["Amina", "Chidi", "Tobi", "Efe", "Zainab", "Ngozi", "Musa", "Ifeoma", "Sadiq", "Bisi", "Emeka", "Halima", "Kunle", "Ada", "Yusuf", "Funke", "Uche", "Aisha", "Segun", "Nkechi", "Ibrahim", "Temi", "Obinna", "Rahma", "Dayo", "Chioma", "Bello", "Simi", "Tunde", "Maryam"];
const LAST = ["Bello", "Okafor", "Adeyemi", "Oghene", "Musa", "Eze", "Danladi", "Obi", "Lawal", "Akande"];

async function adult(name: string, email: string): Promise<string> {
  const id = crypto.randomUUID();
  await classRepo().putTeacher({ id, name, country: "NG", consent, createdAt: consent.at });
  await createAccountFor({ kind: "email", identifier: email, name, password: PASSWORD, profileId: id, role: "adult" });
  await (await getDb()).update(authUsers).set({ temporaryPassword: false }).where(eq(authUsers.profileId, id));
  return id;
}
const ok = <T,>(value: T | "taken"): T => {
  if (value === "taken") throw new Error("The seed's own things are taken");
  return value;
};
/** The same marks every time: a student is steadily good or weak, and a little different in each subject. */
const mark = (student: number, subject: number, part: number, max: number) => Math.round((max * Math.min(98, Math.max(18, 44 + ((student * 37) % 48) + ((subject * 13 + part * 7 + student * 5) % 23) - 8))) / 100);

async function main() {
  if (storeMode() !== "db" || process.env.DATABASE_URL) throw new Error("This only ever fills a throwaway PGlite folder.");
  if (!PASSWORD) throw new Error("Set E2E_PEOPLE_PASSWORD.");
  const country = getCountry("NG");
  const today = todayIn(country.timeZone);
  const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  const year = "2026/2027";
  const school = await insertSchool({ name: "Harmony Academy, Ibadan", country: "NG", region: "Oyo", town: "Ibadan", phone: "08035556677" });
  await decideSchool(school.id, "approved", "seed");
  const repo = forSchool(school.id);
  let n = 0;
  const usual = usualSchemes(country.results, country.classes.map((c) => c.id), () => `s${(n += 1)}`);
  // One of the ways has everything a school can add to its report sheets.
  const skills = ["Handwriting", "Sports and games", "Handling of tools", "Music"].map((name, i) => ({ key: `k${i}`, name, group: "g2" }));
  const schemes = usual.map((s, i) => (i === usual.length - 1 ? { ...s, positions: true, earlierTerms: true, overall: true, ratingGroups: [{ key: "g1", name: "Behaviour" }, { key: "g2", name: "Skills" }], ratings: [...s.ratings.map((r) => ({ ...r, group: "g1" })), ...skills] } : s));
  await repo.changeSchool({ subjects: SUBJECTS, setup: { calendar: "done", classes: "done", subjects: "done", staff: "done", students: "done" }, calendar: { year, term: 0, startsOn: day(-80), endsOn: day(9) }, ...(FULL ? { schemes, letterhead: { motto: "Light and truth", address: "12 Ring Road, Challenge", phone: "08035556677", email: "office@harmony.example" } } : {}) });
  const staff = async (name: string, email: string, admin = false) => (await repo.addStaff({ profileId: await adult(name, email), name, admin })).id;
  const head = await staff("Folake Adebayo", "folake@harmony.test", true);
  const own = await staff("Tunji Bakare", "tunji@harmony.test");
  const other = await staff("Halima Yusuf", "halima@harmony.test");
  const levels = country.classes.slice(-3).map((c) => c.id);
  const klassOf = async (level: string, classTeacherId: string) => {
    const klass = ok(await repo.addClass({ level, arm: "Gold" }));
    await repo.changeClass(klass.id, { classTeacherId });
    return klass;
  };
  const first = await klassOf(levels[0]!, own);
  const rest = [await klassOf(levels[1]!, other), await klassOf(levels[2]!, head)];
  for (const [c, klass] of [first, ...rest].entries()) for (const [i, s] of SUBJECTS.entries()) await repo.setTeaching({ classId: klass.id, subjectKey: s.key, staffId: s.key === "physics" || s.key === "maths" ? own : [other, head][(i + c) % 2]! });
  await syncSchool(repo);

  const scheme = schemes.find((s) => s.levels.includes(levels[0]!))!;
  for (const [c, klass] of [first, ...rest].entries()) {
    const size = c === 0 ? 30 : 24;
    const list = ok(await repo.addStudents(FIRST.slice(0, size).map((f, i) => ({ classId: klass.id, name: `${LAST[(i * 3 + c) % LAST.length]} ${f}`, admissionNo: `HA/${24 - c}/${i + 101}` }))));
    // The journey says how the school marks by itself, so its class starts with nothing on the sheet.
    if (!FULL) continue;
    const sheet = await repo.openSheet({ classId: klass.id, year, term: 0, scheme });
    const handedIn: Record<string, { at: string; by: string }> = {};
    for (const [s, subject] of SUBJECTS.entries()) {
      if (c === 0 && subject.key === "physics") continue;
      const rows = list.flatMap((student, i): Array<{ studentId: string; marks: Marks }> => {
        if (subject.key === "further-mathematics" && i % 3 !== 0) return [];
        const marks: Marks = Object.fromEntries(scheme.parts.map((p, k) => [p.key, (i * 7 + s + k) % 61 === 0 ? "absent" : mark(i, s, k, p.max)]));
        if (c === 0 && subject.key === "maths" && (i === 4 || i === 17)) marks[scheme.parts.at(-1)!.key] = null;
        return [{ studentId: student.id, marks }];
      });
      await repo.putScores(sheet.id, subject.key, rows);
      if (!(c === 0 && (subject.key === "maths" || subject.key === "yoruba"))) handedIn[subject.key] = { at: new Date(Date.now() - (s + 1) * DAY).toISOString(), by: other };
    }
    await repo.changeSheet(sheet.id, { handedIn });
    const notes = list.slice(0, c === 0 ? 11 : size).map((s, i) => ({ studentId: s.id, notes: { ratings: Object.fromEntries(scheme.ratings.map((r, k) => [r.key, 3 + ((i + k) % 3)])), teacherComment: ["A pleasure to teach. Keep reading every day.", "Good work this term, and there is more to come.", "Has the ability. More practice at home will show it."][i % 3]! } }));
    await repo.putNotes(sheet.id, notes);
  }
  return school.id;
}

main()
  .then((id) => console.log(`Seeded a school for results: ${id}`))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());

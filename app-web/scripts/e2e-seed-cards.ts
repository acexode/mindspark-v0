/**
 * A school with published results for the report cards' browser journey (tests/e2e/schools/cards.spec.ts), made on the server
 * because entering, approving and publishing marks have a journey of their own. Runs before the app starts
 * (scripts/e2e-schools.ts). Obi Ada has a log-in, a parent, and some learning; the big class is there to be printed.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getPrivacyNotice } from "../lib/content/legal";
import type { ReportCard, ResultScheme } from "../lib/domain/school-results/types";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "../lib/domain/student/types";
import { linkGuardian } from "../lib/server/adults/guardians";
import { createAccountFor } from "../lib/server/auth";
import { classRepo } from "../lib/server/classes/store";
import { closeDb, getDb } from "../lib/server/db/client";
import { storeMode } from "../lib/server/db/config";
import { authUsers } from "../lib/server/db/schema";
import { writeProfileById } from "../lib/server/profile/store";
import { decideSchool, forSchool, insertSchool } from "../lib/server/schools/repo";
import { BANDS, classCards, CREST, FIVE_PARTS, manyNames, NAMES, SUBJECT_LIST, THREE_PARTS, type ClassOptions } from "../tests/helpers/report-card";

const PASSWORD = process.env.E2E_PEOPLE_PASSWORD ?? "";
const consent = { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version };
const SCHOOL = { name: "Harmattan College, Zaria", town: "Zaria", region: "Kaduna" };

async function account(name: string, identifier: string, role: "adult" | "student", profile?: Partial<StudentProfile>): Promise<string> {
  const id = crypto.randomUUID();
  if (role === "student") await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, onboarded: true, educationLevel: "secondary", consent: { ...consent, guardianAware: true, via: "signup" }, ...profile });
  else await classRepo().putTeacher({ id, name, country: "NG", consent, createdAt: consent.at });
  await createAccountFor({ kind: identifier.includes("@") ? "email" : "username", identifier, name, password: PASSWORD, profileId: id, role });
  // An account made for someone starts with a password to change. These people chose theirs long ago.
  await (await getDb()).update(authUsers).set({ temporaryPassword: false }).where(eq(authUsers.profileId, id));
  return id;
}

type Repo = ReturnType<typeof forSchool>;
const scheme = (options: ClassOptions): ResultScheme => ({ id: "all", name: "All", levels: [], parts: options.parts ?? THREE_PARTS, bands: BANDS, positions: Boolean(options.positions), comparisons: Boolean(options.comparisons), ratings: [] });

async function newClass(repo: Repo, level: string, arm: string, names: string[]) {
  const klass = await repo.addClass({ level, arm });
  if (klass === "taken") throw new Error("taken");
  const listed = await repo.addStudents(names.map((name, i) => ({ classId: klass.id, name, admissionNo: `HC/${level}${arm}/${101 + i}` })));
  if (listed === "taken") throw new Error("taken");
  return { klass, idOf: (name: string) => listed.find((s) => s.name === name)!.id, name: `${level} ${arm}`, level, names };
}

async function results(repo: Repo, made: Awaited<ReturnType<typeof newClass>>, options: ClassOptions, status: "published" | "approved") {
  const cards = classCards(made.names, { school: SCHOOL, className: made.name, level: made.level, ...options });
  const sheet = await repo.openSheet({ classId: made.klass.id, year: "2026/2027", term: options.term ?? 0, scheme: scheme(options) });
  await repo.putCards(sheet.id, cards.map((card: ReportCard) => ({ studentId: made.idOf(card.student.name), card })));
  await repo.changeSheet(sheet.id, { status, publishedAt: status === "published" ? cards[0]!.publishedAt : null });
  return sheet.id;
}

const LONG = "Ada has had a term to be proud of in the sciences, and the project on clean water was the best in the class. Mathematics is holding the result back: there were missing answers in both tests, and the working is often right until the last line. Twenty minutes every evening and asking for help early would change this quickly. Please also see that the reading glasses come to school each day.";

async function main() {
  if (storeMode() !== "db" || process.env.DATABASE_URL) throw new Error("This only ever fills a throwaway PGlite folder.");
  if (!PASSWORD) throw new Error("Set E2E_PEOPLE_PASSWORD.");
  const school = await insertSchool({ ...SCHOOL, country: "NG", phone: "08031234567" });
  await decideSchool(school.id, "approved", "seed");
  const repo = forSchool(school.id);
  await repo.changeSchool({ subjects: SUBJECT_LIST, logo: CREST, schemes: [{ ...scheme({ positions: true }), levels: ["SS2", "SS3"] }], calendar: { year: "2026/2027", term: 1, startsOn: "2027-01-11", endsOn: "2027-04-02" } });
  await repo.addStaff({ profileId: await account("Halima Lawal", "halima@harmattan.test", "adult"), name: "Halima Lawal", admin: true });

  const gold = await newClass(repo, "SS2", "Gold", NAMES);
  const ada = { "Obi Ada": { maths: { t1: 6, t2: "absent" as const, exam: 25 }, chemistry: { t1: 9, t2: 8, exam: 27 }, physics: { t1: 17, t2: 16, exam: 49 } } };
  const correct = (card: ReportCard): ReportCard => (card.student.name === "Obi Ada" ? { ...card, corrections: [{ at: "2027-01-14T10:00:00.000Z", said: "Physics, 2nd test: 12 changed to 16" }] } : card);
  const first = await results(repo, gold, { marks: ada, positions: true, change: correct }, "published");
  const second = await results(repo, gold, { marks: ada, positions: true, term: 1 }, "approved");

  const weak = ["sec.mathematics.algebra.linear-equations", "sec.mathematics.algebra.quadratic-equations"];
  const mastery = Object.fromEntries(weak.map((id, i) => [id, { subtopicId: id, score: 18 + i * 9, state: "exploring" as const, evidenceCount: 7, lastPractisedAt: consent.at }]));
  const adaId = await account("Obi Ada", "ada.harmattan", "student", { preferredName: "Ada", classLevel: "SS2", selectedSubjectIds: ["sec.mathematics", "sec.english", "sec.physics"], mastery });
  await repo.changeStudent(gold.idOf("Obi Ada"), { profileId: adaId, madeBySchool: true, agreedAt: consent.at });
  await linkGuardian({ adultId: await account("Mrs Obi", "obi@harmattan.test", "adult"), childId: adaId, via: "school", shares: null, consent });

  // The fullest sheet there is: 60 students, 15 subjects, five parts, the year's terms, places, comparisons, long names and long words.
  const names = manyNames(59);
  const big = await newClass(repo, "SS3", "Emerald", ["Oluwaseunfunmi-Adebayo Chukwuemeka Nnamdi-Okonkwo", ...names]);
  const full = await results(repo, big, { everything: true, parts: FIVE_PARTS, positions: true, comparisons: true, term: 2, change: (card) => ({ ...card, teacherComment: { text: LONG, by: "Oluwaseunfunmi Adebayo-Okonkwo" }, corrections: [{ at: "2027-07-28T10:00:00.000Z", said: "Christian Religious Studies, 2nd test: 5 changed to 8" }] }) }, "published");
  // For the journey: an unpublished sheet has an address nobody is told, and the journey tries it.
  writeFileSync(path.join(process.env.MINDSPARK_DATA_DIR ?? ".", "e2e-cards.json"), JSON.stringify({ school: school.id, first, second, full, child: adaId }));
  console.log("Seeded a school with report cards.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());

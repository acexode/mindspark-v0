/**
 * An approved school for the students' browser journey, made on the server because its sign-up and approval screens have a
 * journey of their own. Runs before the app starts (scripts/e2e-schools.ts); PGlite allows one process per folder.
 * E2E_SEED_FULL=1 also fills one class with students who have learnt something, for looking at the pages with real numbers.
 */
import { getPrivacyNotice } from "../lib/content/legal";
import { emptyRecord } from "../lib/domain/mastery/mastery";
import { DEFAULT_STUDENT_PROFILE } from "../lib/domain/student/types";
import type { SchoolSubject } from "../lib/domain/schools/types";
import { createAccountFor } from "../lib/server/auth";
import { testSubject } from "../lib/server/classes/bank";
import { classRepo } from "../lib/server/classes/store";
import { closeDb } from "../lib/server/db/client";
import { storeMode } from "../lib/server/db/config";
import { linkGuardian } from "../lib/server/adults/guardians";
import { writeProfileById } from "../lib/server/profile/store";
import { decideSchool, forSchool, insertSchool } from "../lib/server/schools/repo";
import { syncSchool } from "../lib/server/schools/rooms";

const PASSWORD = process.env.E2E_PEOPLE_PASSWORD ?? "";
const SUBJECTS: SchoolSubject[] = [
  { key: "english", name: "English", subjectId: "sec.english" },
  { key: "maths", name: "Mathematics", subjectId: "sec.mathematics" },
  { key: "physics", name: "Physics", subjectId: "sec.physics" },
  { key: "yoruba", name: "Yoruba" },
];
const consent = { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version };

async function adult(name: string, email: string): Promise<string> {
  const id = crypto.randomUUID();
  await classRepo().putTeacher({ id, name, country: "NG", consent, createdAt: consent.at });
  await createAccountFor({ kind: "email", identifier: email, name, password: PASSWORD, profileId: id, role: "adult" });
  await settle(id);
  return id;
}
/** An account made for someone starts with a password to change. These people chose theirs long ago. */
const settle = async (id: string) => {
  const { getDb } = await import("../lib/server/db/client");
  const { authUsers } = await import("../lib/server/db/schema");
  const { eq } = await import("drizzle-orm");
  await (await getDb()).update(authUsers).set({ temporaryPassword: false }).where(eq(authUsers.profileId, id));
};

const student = async (name: string, classLevel: string, username: string, extra: object = {}) => {
  const id = crypto.randomUUID();
  await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, onboarded: true, educationLevel: "secondary", classLevel, preferredName: name, selectedSubjectIds: ["sec.mathematics", "sec.english"], consent: { ...consent, guardianAware: true, via: "signup" }, ...extra });
  await createAccountFor({ kind: "username", identifier: username, name, password: PASSWORD, profileId: id, role: "student" });
  await settle(id);
  return id;
};

const FIRST = ["Amina", "Chidi", "Tobi", "Efe", "Zainab", "Ngozi", "Musa", "Ifeoma", "Sadiq", "Bisi", "Emeka", "Halima", "Kunle", "Ada", "Yusuf", "Funke", "Uche", "Aisha", "Segun", "Nkechi", "Ibrahim", "Temi"];
const LAST = ["Bello", "Okafor", "Adeyemi", "Oghene", "Musa", "Eze", "Danladi", "Obi", "Lawal", "Akande"];

async function fill(repo: ReturnType<typeof forSchool>, classId: string) {
  const names = FIRST.map((f, i) => `${LAST[(i * 3) % LAST.length]} ${f}`);
  const listed = await repo.addStudents(names.map((name, i) => ({ classId, name, admissionNo: `UC/24/${String(i + 101)}` })));
  if (listed === "taken") throw new Error("The seed's numbers are taken");
  const subtopics = ["sec.mathematics", "sec.english", "sec.physics"].map((id) => testSubject(id, "SS2")?.subject.topics.map((t) => t.subtopics.map((s) => s.id)) ?? []);
  for (const [i, row] of listed.entries()) {
    if (i >= 19) continue; // three with no log-in yet
    const mastery = Object.fromEntries(
      subtopics.flatMap((topics, s) => topics.slice(0, 7).flatMap((ids, t) => ids.slice(0, 3).map((id) => [id, { ...emptyRecord(id), score: Math.min(97, Math.max(8, 78 - t * 9 - s * 5 + ((i * 37 + t * 23) % 47) - 20)), evidenceCount: i % 6 === 5 && t > 2 ? 2 : 12 }]))),
    );
    const misconceptions = Object.fromEntries(
      (["percentage-of-wrong-base", "truncates-instead-of-rounding"] as const).flatMap((slug, k) => (i % (k + 2) === 0 ? [[`sec.mathematics.mc.${slug}`, { status: "confirmed" as const, hits: [], since: "2026-12-01", reason: "Seen twice" }]] : [])),
    );
    const id = await student(row.name, "SS2", `s${i}.${row.name.split(" ")[1]!.toLowerCase()}`, { mastery, misconceptions });
    await repo.changeStudent(row.id, { profileId: id, madeBySchool: i !== 4, agreedAt: i < 17 ? consent.at : null });
    if (i === 0) await linkGuardian({ adultId: await adult("Mrs Bello", "parent@unity.test"), childId: id, via: "school", shares: null, consent: { at: consent.at, noticeVersion: consent.noticeVersion } });
  }
}

async function main() {
  if (storeMode() !== "db" || process.env.DATABASE_URL) throw new Error("This only ever fills a throwaway PGlite folder.");
  if (!PASSWORD) throw new Error("Set E2E_PEOPLE_PASSWORD.");
  const school = await insertSchool({ name: "Unity College, Kano", country: "NG", region: "Kano", town: "Kano", phone: "08031234567" });
  await decideSchool(school.id, "approved", "seed");
  const repo = forSchool(school.id);
  await repo.changeSchool({ subjects: SUBJECTS });
  const staff = async (name: string, email: string, admin = false) => (await repo.addStaff({ profileId: await adult(name, email), name, admin })).id;
  const head = await staff("Grace Adeyemi", "grace@unity.test", true);
  const maths = await staff("Samuel Sani", "samuel@unity.test");
  const tutor = await staff("Ruth Eze", "ruth@unity.test");
  for (const [level, arm] of [["JSS1", "Blue"], ["JSS2", "Blue"], ["SS1", "Gold"], ["SS2", "Gold"], ["SS2", "Silver"], ["SS3", "Gold"]] as const) {
    const klass = await repo.addClass({ level, arm });
    if (klass === "taken") throw new Error("taken");
    if (level === "SS2" && arm === "Gold") await repo.changeClass(klass.id, { classTeacherId: tutor });
    await repo.setTeaching({ classId: klass.id, subjectKey: "maths", staffId: maths });
    await repo.setTeaching({ classId: klass.id, subjectKey: "english", staffId: tutor });
    await repo.setTeaching({ classId: klass.id, subjectKey: "yoruba", staffId: head });
    if (level === "SS2" && arm === "Gold" && process.env.E2E_SEED_FULL) await fill(repo, klass.id);
  }
  await syncSchool(repo);
  await student("Amaka Nwosu", "SS2", "amaka.nwosu");
  return school.id;
}

main()
  .then((id) => console.log(`Seeded a school: ${id}`))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());

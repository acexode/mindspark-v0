/**
 * Hillcrest School, for the register and notices journey (tests/e2e/schools/days.spec.ts): a school in the middle of a
 * term, a class teacher, a student, and one parent with children in two classes. Run by scripts/e2e-schools.ts.
 * E2E_SEED_FULL=1 makes it the size of a real one, with a month of registers, for looking at the pages.
 */
import { getPrivacyNotice } from "../lib/content/legal";
import { todayIn } from "../lib/domain/schools/calendar";
import type { DayMark } from "../lib/domain/school-days/types";
import type { SchoolSubject } from "../lib/domain/schools/types";
import { emptyRecord } from "../lib/domain/mastery/mastery";
import { DEFAULT_STUDENT_PROFILE } from "../lib/domain/student/types";
import { linkGuardian } from "../lib/server/adults/guardians";
import { createAccountFor } from "../lib/server/auth";
import { testSubject } from "../lib/server/classes/bank";
import { classRepo } from "../lib/server/classes/store";
import { closeDb, getDb } from "../lib/server/db/client";
import { storeMode } from "../lib/server/db/config";
import { authUsers } from "../lib/server/db/schema";
import { writeProfileById } from "../lib/server/profile/store";
import { decideSchool, forSchool, insertSchool } from "../lib/server/schools/repo";
import { syncSchool } from "../lib/server/schools/rooms";
import { eq } from "drizzle-orm";

const PASSWORD = process.env.E2E_PEOPLE_PASSWORD ?? "";
const FULL = Boolean(process.env.E2E_SEED_FULL);
const SUBJECTS: SchoolSubject[] = [
  { key: "maths", name: "Mathematics", subjectId: "sec.mathematics" },
  { key: "english", name: "English", subjectId: "sec.english" },
];
const consent = { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version };
const today = todayIn("Africa/Lagos");
const shift = (by: number) => new Date(Date.parse(`${today}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

async function account(name: string, identifier: string, role: "adult" | "student", profile: object = {}): Promise<string> {
  const id = crypto.randomUUID();
  if (role === "adult") await classRepo().putTeacher({ id, name, country: "NG", consent, createdAt: consent.at });
  else await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, onboarded: true, educationLevel: "secondary", preferredName: name.split(" ")[1]!, selectedSubjectIds: ["sec.mathematics", "sec.english"], consent: { ...consent, guardianAware: true, via: "signup" }, ...profile });
  await createAccountFor({ kind: identifier.includes("@") ? "email" : "username", identifier, name, password: PASSWORD, profileId: id, role });
  await (await getDb()).update(authUsers).set({ temporaryPassword: false }).where(eq(authUsers.profileId, id));
  return id;
}

const FIRST = ["Blessing", "Istifanus", "Nanret", "Joy", "Bature", "Rahila", "Chundung", "Samson", "Talatu", "Gideon", "Hauwa", "Nenrot", "Esther", "Dung", "Maryam"];
const LAST = ["Gyang", "Bot", "Dalyop", "Lar", "Choji", "Musa", "Davou", "Okoro", "Audu", "Bulus", "Wuyep"];
const names = (n: number, from: number) => Array.from({ length: n }, (_, i) => `${LAST[(i * 7 + from) % LAST.length]} ${FIRST[(i + from) % FIRST.length]}`);

type Repo = ReturnType<typeof forSchool>;
/** Some of the class study, and find the later topics hard. Those who agreed are all but the last. */
async function learners(repo: Repo, rows: ReadonlyArray<{ id: string; name: string }>, classLevel: string, tag: string, studying = true) {
  const subtopics = SUBJECTS.map((s) => testSubject(s.subjectId!, classLevel)?.subject.topics.map((t) => t.subtopics.map((x) => x.id)) ?? []);
  for (const [i, row] of rows.entries()) {
    const mastery = Object.fromEntries(subtopics.flatMap((topics, s) => topics.slice(0, 6).flatMap((ids, t) => ids.slice(0, 3).map((id) => [id, { ...emptyRecord(id), score: Math.min(95, Math.max(10, 80 - t * 11 - s * 6 + ((i * 31) % 25))), evidenceCount: 10 }]))));
    const activity = studying && i % 4 !== 3 ? Object.fromEntries([0, 1, 3].map((d) => [shift(-d), { answered: 6 + i * 2 + d, correct: 4, lessons: 1 }])) : {};
    const id = await account(row.name, `${tag}${i}.hillcrest`, "student", { classLevel, mastery, activity });
    await repo.changeStudent(row.id, { profileId: id, madeBySchool: true, agreedAt: i === rows.length - 1 ? null : consent.at });
  }
}

async function add(repo: Repo, classId: string, list: string[]) {
  const made = await repo.addStudents(list.map((name) => ({ classId, name, admissionNo: null })));
  if (made === "taken") throw new Error("taken");
  return made;
}

async function main() {
  if (storeMode() !== "db" || process.env.DATABASE_URL) throw new Error("This only ever fills a throwaway PGlite folder.");
  if (!PASSWORD) throw new Error("Set E2E_PEOPLE_PASSWORD.");
  const school = await insertSchool({ name: "Hillcrest School, Jos", country: "NG", region: "Plateau", town: "Jos", phone: "08031234599" });
  await decideSchool(school.id, "approved", "seed");
  const repo = forSchool(school.id);
  const year = Number(shift(-30).slice(0, 4));
  const setup = { calendar: "done", classes: "done", subjects: "done", staff: "done", students: "done" } as const;
  await repo.changeSchool({ setup, subjects: SUBJECTS, calendar: { year: `${year}/${year + 1}`, term: 0, startsOn: shift(-40), endsOn: shift(40) } });
  const head = await repo.addStaff({ profileId: await account("Comfort Danjuma", "comfort@hillcrest.test", "adult"), name: "Comfort Danjuma", admin: true });
  const peter = await repo.addStaff({ profileId: await account("Peter Gyang", "peter@hillcrest.test", "adult"), name: "Peter Gyang", admin: false });

  const classes = new Map<string, string>();
  for (const level of FULL ? ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"] : ["JSS1", "SS2"]) {
    const klass = await repo.addClass({ level, arm: "", ...(level === "SS2" ? { classTeacherId: peter.id } : {}) });
    if (klass === "taken") throw new Error("taken");
    classes.set(level, klass.id);
    for (const { key } of SUBJECTS) await repo.setTeaching({ classId: klass.id, subjectKey: key, staffId: level === "SS2" ? peter.id : head.id });
  }

  const [lydia, ...rest] = await add(repo, classes.get("SS2")!, ["Pam Lydia", ...names(FULL ? 57 : 5, 0)]);
  const [daniel] = await add(repo, classes.get("JSS1")!, ["Pam Daniel", ...(FULL ? names(41, 3) : [])]);
  const child = async (row: { id: string; name: string }, username: string, classLevel: string) => {
    const id = await account(row.name, username, "student", { classLevel });
    await repo.changeStudent(row.id, { profileId: id, madeBySchool: true });
    return id;
  };
  const mum = await account("Mrs Pam", "pam@hillcrest.test", "adult");
  for (const childId of [await child(lydia!, "lydia.pam", "SS2"), await child(daniel!, "daniel.pam", "JSS1")]) await linkGuardian({ adultId: mum, childId, via: "school", shares: null, consent: null });
  await learners(repo, rest.slice(0, FULL ? 9 : 5), "SS2", "ss");

  if (FULL) {
    for (const [level, n, sharing, studying] of [["JSS2", 38, 5, true], ["JSS3", 44, 6, false], ["SS1", 51, 2, true], ["SS3", 47, 8, true]] as const) await learners(repo, (await add(repo, classes.get(level)!, names(n, n))).slice(0, sharing), level, level.toLowerCase(), studying);
    const all = await repo.students();
    for (const [c, classId] of [...classes.values()].entries())
      for (let back = 28; back >= 0; back--) {
        const day = shift(-back);
        if ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) || (back === 0 && c > 2)) continue;
        const marks = Object.fromEntries(all.filter((s) => s.classId === classId).map((s, i): [string, DayMark] => [s.id, (i * 13 + back * 7 + c) % 23 === 0 ? "absent" : (i * 5 + back * 11) % 29 === 0 ? "late" : "here"]));
        await repo.putRegister({ classId, day, marks, takenBy: classId === classes.get("SS2") ? peter.id : head.id });
      }
  }
  await syncSchool(repo);
  return school.id;
}

main()
  .then((id) => console.log(`Seeded Hillcrest: ${id}`))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());

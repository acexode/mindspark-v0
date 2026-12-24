import { getPrivacyNotice } from "@/lib/content/legal";
import { DEFAULT_STUDENT_PROFILE } from "@/lib/domain/student/types";
import type { SchoolSubject } from "@/lib/domain/schools/types";
import { signIn, signUp } from "@/lib/server/auth";
import { classRepo } from "@/lib/server/classes/store";
import { writeProfileById } from "@/lib/server/profile/store";
import { decideSchool, forSchool, insertSchool } from "@/lib/server/schools/repo";
import { clearTestCookies, testRequest } from "./cookie-jar";

/**
 * A made-up school for tests, and people for it. Needs database mode (`useStoreMode("db")`) and the cookie-jar mocks. Each
 * person's browser is entered with `person.enter()`; signing in runs real scrypt, so make few.
 */
export const PASSWORD = "harmattan mornings";
let n = 0;

export interface Person {
  id: string;
  name: string;
  email: string;
  enter: () => Promise<void>;
}

function newBrowser() {
  clearTestCookies();
  n += 1;
  testRequest.headers.set("x-forwarded-for", `203.0.${Math.floor(n / 250) + 1}.${(n % 250) + 1}`);
}

async function person(name: string, role: "adult" | "teacher" | "student"): Promise<Person> {
  newBrowser();
  const id = crypto.randomUUID();
  const email = `p${n}.${Math.random().toString(36).slice(2, 8)}@example.com`;
  const consent = { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version };
  if (role === "student") await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, onboarded: true, preferredName: name, consent: { ...consent, guardianAware: true, via: "signup" } });
  else await classRepo().putTeacher({ id, name, country: "NG", consent, createdAt: consent.at });
  const made = await signUp({ kind: "email", identifier: email, name, password: PASSWORD, profileId: id, role });
  if (!made.ok) throw new Error(`Could not make ${name}: ${made.reason}`);
  return {
    id,
    name,
    email,
    enter: async () => {
      newBrowser();
      const outcome = await signIn(email, PASSWORD);
      if (!outcome.ok) throw new Error(`${name} could not log in: ${outcome.reason}`);
    },
  };
}
export const adult = (name: string) => person(name, "adult");
export const oldTeacher = (name: string) => person(name, "teacher");
export const student = (name: string) => person(name, "student");

export const SUBJECTS: SchoolSubject[] = [
  { key: "maths", name: "Mathematics", subjectId: "sec.mathematics" },
  { key: "yoruba", name: "Yoruba" },
];

/** An approved school with a head, a class, a Mathematics and a Yoruba lesson taught by the head, and one name on the list. */
export async function makeSchool(name: string, head: Person) {
  const school = await insertSchool({ name, country: "NG", region: "Kano", town: "Kano", phone: "08031234567" });
  await decideSchool(school.id, "approved", "test");
  const repo = forSchool(school.id);
  await repo.changeSchool({ subjects: SUBJECTS });
  const staff = await repo.addStaff({ profileId: head.id, name: head.name, admin: true });
  const klass = await repo.addClass({ level: "SS2", arm: "Gold" });
  if (klass === "taken") throw new Error("taken");
  const maths = await repo.setTeaching({ classId: klass.id, subjectKey: "maths", staffId: staff.id });
  const yoruba = await repo.setTeaching({ classId: klass.id, subjectKey: "yoruba", staffId: staff.id });
  const listed = await repo.addStudents([{ classId: klass.id, name: "Ada Obi", admissionNo: "001" }]);
  if (listed === "taken") throw new Error("taken");
  return { school, repo, staff, klass, maths, yoruba, listed: listed[0]! };
}

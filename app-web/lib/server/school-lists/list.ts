import "server-only";
import { getCountry } from "@/lib/content/countries";
import { loginState, type LoginState } from "@/lib/domain/school-lists/status";
import type { SchoolStudent } from "@/lib/domain/schools/types";
import { nameOfClass, type ListPass } from "./access";
import { loginFacts, type LoginFacts } from "./facts";

/** One name as staff see it. Never a profile id, and nothing of what the student has learnt. */
export interface ListedStudent {
  id: string;
  name: string;
  classId: string | null;
  className: string;
  admissionNo: string;
  state: LoginState;
  /** Only for an account the school made: a student's own is theirs. */
  username: string | null;
  agreed: boolean;
  leftAt: string | null;
}

export interface ClassChoice {
  id: string;
  name: string;
  level: string;
  levelName: string;
  arm: string;
}

export function choicesOf(pass: Pick<ListPass, "classes" | "school">): ClassChoice[] {
  const country = getCountry(pass.school.country);
  return pass.classes.map((c) => ({ id: c.id, name: nameOfClass(country, c), level: c.level, levelName: country.classes.find((l) => l.id === c.level)?.name ?? c.level, arm: c.arm }));
}

function toListed(student: SchoolStudent, facts: LoginFacts | undefined, classNames: ReadonlyMap<string, string>): ListedStudent {
  const state = loginState(student, facts);
  return {
    id: student.id,
    name: student.name,
    classId: student.classId,
    className: student.classId ? (classNames.get(student.classId) ?? "") : "",
    admissionNo: student.admissionNo ?? "",
    state,
    username: student.madeBySchool && state !== "none" ? (facts?.signInName ?? null) : null,
    agreed: student.agreedAt !== null,
    leftAt: student.leftAt,
  };
}

/** The names in the classes this person may work with; an administrator also gets those who have left. */
export async function listOf(pass: ListPass, options: { classId?: string } = {}): Promise<ListedStudent[]> {
  const mine = new Map(choicesOf(pass).map((c) => [c.id, c.name]));
  const students = (await pass.repo.students({ classId: options.classId, left: pass.staff.admin })).filter((s) => (s.classId ? mine.has(s.classId) : pass.staff.admin && s.leftAt));
  const facts = await loginFacts(students.flatMap((s) => s.profileId ?? []));
  return students.map((s) => toListed(s, s.profileId ? facts.get(s.profileId) : undefined, mine)).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

export async function listedOne(pass: ListPass, student: SchoolStudent): Promise<ListedStudent> {
  const facts = student.profileId ? (await loginFacts([student.profileId])).get(student.profileId) : undefined;
  return toListed(student, facts, new Map(choicesOf(pass).map((c) => [c.id, c.name])));
}

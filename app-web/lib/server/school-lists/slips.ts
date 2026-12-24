import "server-only";
import { randomInt } from "node:crypto";
import { usernamesFor } from "@/lib/domain/school-lists/names";
import { newSlipPassword } from "@/lib/domain/school-lists/password";
import { canHaveSlip, canReset } from "@/lib/domain/school-lists/status";
import { GUARDIAN_SLIP_LASTS } from "@/lib/domain/schools/codes";
import type { SchoolStudent } from "@/lib/domain/schools/types";
import { accountForProfile, createAccountFor, isTaken, resetPassword } from "@/lib/server/auth";
import { inTransaction } from "@/lib/server/db/client";
import { readProfileById, writeProfileById } from "@/lib/server/profile/store";
import { createInvite } from "@/lib/server/schools/invites";
import { record } from "@/lib/server/schools/log";
import { actorOf, no, type ListPass, type Outcome } from "./access";
import { choicesOf, listedOne } from "./list";
import { firstProfile } from "./new-profile";

/**
 * Making log-ins. Hashing a password is slow on purpose, so a school's list is done a few names at a time: the page asks
 * for the next few when these are back, which is also its progress. Each name is claimed before its account is made, so
 * stopping anywhere loses nothing: names without a finished account are simply still to do.
 *
 * Passwords and codes go back to the page that asked and nowhere else. They are not kept, logged or shown again.
 */
export const SLIPS_AT_ONCE = 8;
/** Two at a time leaves the server's other threads for everybody else. */
const HASHING_AT_ONCE = 2;
const TOLD = "Parents have been told.";
const TOLD_LASTS = 12 * 60 * 60 * 1000;
const pick = (n: number) => randomInt(n);

export interface Slip {
  studentId: string;
  name: string;
  className: string;
  username: string;
  password: string;
  /** For a student who already has an account of their own. */
  linkCode: string;
  parentCode: string;
}
export type SlipResult = { studentId: string; name: string } & ({ ok: true; slip: Slip } | { ok: false; why: string });

/** Written down once for a run, before the first account: who made them, and that they said parents know. */
export async function startSlips(pass: ListPass, count: number, told: boolean): Promise<Outcome> {
  if (!told) return no("Tick the box to say parents have been told.");
  await record({ action: "accounts-made", said: `Making log-ins for ${count === 1 ? "1 student" : `${count} students`}. ${TOLD}`, actor: actorOf(pass), schoolId: pass.school.id });
  return { ok: true };
}

const toldLately = async (pass: ListPass) => {
  const since = new Date(Date.now() - TOLD_LASTS).toISOString();
  return (await pass.repo.log(100)).some((e) => e.action === "accounts-made" && e.actorId === pass.adult.id && e.at > since && e.said.endsWith(TOLD));
};

/** `again`: new passwords for slips that were lost before anyone used them. Without it a name that has an account is left alone. */
export async function makeSlips(pass: ListPass, studentIds: readonly string[], again: boolean): Promise<Outcome<{ results: SlipResult[] }>> {
  if (studentIds.length > SLIPS_AT_ONCE) return no("That's too many at once.");
  if (!(await toldLately(pass))) return no("Start again from the beginning, so you can say parents have been told.");
  const results: SlipResult[] = new Array(studentIds.length);
  let next = 0;
  const worker = async () => {
    while (next < studentIds.length) {
      const i = next++;
      results[i] = await oneSlip(pass, studentIds[i]!, again);
    }
  };
  await Promise.all(Array.from({ length: HASHING_AT_ONCE }, worker));
  return { ok: true, results };
}

async function oneSlip(pass: ListPass, studentId: string, again: boolean): Promise<SlipResult> {
  const student = await pass.repo.studentById(studentId);
  const klass = pass.classes.find((c) => c.id === student?.classId);
  const fail = (why: string): SlipResult => ({ studentId, name: student?.name ?? "", ok: false, why });
  if (!student || student.leftAt || !klass) return fail("No longer on this list.");

  const { state, className } = await listedOne(pass, student);
  if (!canHaveSlip(state)) return fail("Already uses Mindspark, so there is nothing to print.");
  if (state === "waiting" && !again) return fail("Already has a log-in. Print a new slip if theirs is lost.");

  let made: { profileId: string; username: string; password: string } | null;
  if (state === "waiting") {
    const password = newSlipPassword(pick);
    const account = await accountForProfile(student.profileId!);
    made = account && (await resetPassword(account.profileId, password)) ? { profileId: account.profileId, username: account.signInName, password } : null;
  } else made = await newAccount(pass, student, klass.id);
  if (!made) return fail("Somebody else is making this one just now.");

  const by = { createdBy: pass.adult.id, schoolId: pass.school.id };
  const codes = await inTransaction(async () => {
    await pass.repo.dropSlipCodes(student.id, made.profileId);
    const link = await createInvite({ grant: { kind: "student", studentId: student.id }, ...by });
    const parent = await createInvite({ grant: { kind: "guardian", childName: student.name }, childId: made.profileId, lastsMs: GUARDIAN_SLIP_LASTS, ...by });
    return { linkCode: link.code, parentCode: parent.code };
  });
  return { studentId, name: student.name, ok: true, slip: { studentId, name: student.name, className, username: made.username, password: made.password, ...codes } };
}

async function newAccount(pass: ListPass, student: SchoolStudent, classId: string): Promise<{ profileId: string; username: string; password: string } | null> {
  const klass = pass.classes.find((c) => c.id === classId)!;
  // A place claimed earlier, whose account was never finished, goes on under the same id.
  let profileId = student.profileId;
  if (!profileId) {
    profileId = crypto.randomUUID();
    if (!(await pass.repo.claimStudent(student.id, profileId))) return null;
  }
  if (!(await readProfileById(profileId))) await writeProfileById(profileId, await firstProfile(pass.repo, student, klass));
  const password = newSlipPassword(pick);
  for (const username of usernamesFor(student.name, pick)) {
    if (await isTaken("username", username)) continue;
    const made = await createAccountFor({ kind: "username", identifier: username, name: student.name, password, profileId, role: "student" });
    if (made.ok) return { profileId, username, password };
    // "taken" is the name, or this very student in another window.
    if (await accountForProfile(profileId)) return null;
  }
  throw new Error("No free username was found.");
}

/* ------------------------------------------------ a forgotten password */

/** For an account the school made and the student uses. They are signed out everywhere and told who did it. */
export async function giveNewPassword(pass: ListPass, student: SchoolStudent): Promise<Outcome<{ name: string; className: string; username: string; password: string }>> {
  if (student.leftAt) return no(`${student.name} has left the school, so their account is only theirs.`);
  const { state, className } = await listedOne(pass, student);
  if (state === "own") return no(`${student.name} made this account themselves, so the school can't change its password.`);
  if (!canReset(state) || !student.profileId) return no(`${student.name} hasn't logged in yet. Print a new slip instead.`);
  const password = newSlipPassword(pick);
  // Written down first: a reset nobody was told about is worse than a record of one that failed. Not in one transaction,
  // because hashing the password would hold everyone else up.
  await record({ action: "password-reset", said: `Made a new one-time password for ${student.name}.`, actor: actorOf(pass), aboutId: student.profileId, schoolId: pass.school.id });
  if (!(await resetPassword(student.profileId, password))) return no("Something went wrong on our side. Please try again.");
  const account = await accountForProfile(student.profileId);
  return { ok: true, name: student.name, className, username: account!.signInName, password };
}

/** A parent's code on its own, for one who lost the slip or came later. Not for a student who hasn't agreed that this is their school. */
export async function parentCode(pass: ListPass, student: SchoolStudent): Promise<Outcome<{ code: string; expiresAt: string }>> {
  if (student.leftAt || !student.profileId || !(await accountForProfile(student.profileId))) return no(`${student.name} needs a log-in first.`);
  if (!student.madeBySchool && !student.agreedAt) return no(`${student.name} hasn't agreed yet, so the code has to come from them.`);
  const { code, expiresAt } = await createInvite({ grant: { kind: "guardian", childName: student.name }, childId: student.profileId, createdBy: pass.adult.id, schoolId: pass.school.id });
  return { ok: true, code, expiresAt };
}

/** A new linking code for a student who already uses Mindspark and has no slip. */
export async function linkCode(pass: ListPass, student: SchoolStudent): Promise<Outcome<{ code: string; expiresAt: string }>> {
  const { state } = await listedOne(pass, student);
  if (student.leftAt || !canHaveSlip(state)) return no(`${student.name} already has an account here.`);
  const { code, expiresAt } = await createInvite({ grant: { kind: "student", studentId: student.id }, createdBy: pass.adult.id, schoolId: pass.school.id });
  return { ok: true, code, expiresAt };
}

export const classNamesOf = (pass: ListPass) => new Map(choicesOf(pass).map((c) => [c.id, c.name]));

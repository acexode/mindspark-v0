import "server-only";
import { getSubject } from "@/lib/content/loader";
import { readClassCode } from "@/lib/domain/classes/code";
import type { ClassRoom } from "@/lib/domain/classes/types";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { allowSignInAttempt } from "@/lib/server/auth/attempt-store";
import { forSchool } from "@/lib/server/schools/repo";
import { classRepo } from "./store";
import type { Outcome } from "./teacher";

/** A student joining and leaving a class. The id always comes from lib/server/classes/access.ts. */
export const MAX_MEMBERS = 200;
export const MAX_MEMBERSHIPS = 20;

const no = (message: string) => ({ ok: false, message }) as const;

/** What a student is told about a class before they agree to join it. */
export interface ClassFace {
  id: string;
  name: string;
  classLevel: string;
  subjects: string[];
  teacher: string;
  school?: string;
  /** A school keeps its list, so nobody joins or leaves it here. */
  bySchool: boolean;
}

export async function faceOf(room: ClassRoom): Promise<ClassFace> {
  const teacher = await classRepo().getTeacher(room.teacherId);
  const school = room.schoolId ? (await forSchool(room.schoolId).school())?.name : teacher?.school;
  return {
    id: room.id,
    name: room.name,
    classLevel: room.classLevel,
    subjects: room.subjectIds.flatMap((id) => getSubject(id)?.name ?? []),
    teacher: teacher?.name ?? "Your teacher",
    ...(school ? { school } : {}),
    bySchool: Boolean(room.schoolId),
  };
}

/** Looks a code up. Tries are counted, so codes can't be guessed one after another. */
async function roomByCode(profileId: string, raw: string): Promise<Outcome<{ room: ClassRoom }>> {
  const code = readClassCode(raw);
  if (!code) return no("A class code is six letters and numbers, like KHM 4R7. Check it and try again.");
  if (!(await allowSignInAttempt(signInAttemptKey("class-code", profileId)))) return no("That's a lot of tries. Wait a minute, then try again.");
  const room = await classRepo().classByCode(code);
  if (!room) return no("No class has that code. Check it with your teacher: codes can change.");
  if (!room.joining) return no("This class isn't taking new students just now. Ask your teacher to open joining.");
  return { ok: true, room };
}

export async function previewClass(profileId: string, raw: string): Promise<Outcome<{ face: ClassFace; already: boolean }>> {
  const found = await roomByCode(profileId, raw);
  if (!found.ok) return found;
  const already = (await classRepo().membershipsOf(profileId)).some((m) => m.classId === found.room.id);
  return { ok: true, face: await faceOf(found.room), already };
}

export async function joinClass(profileId: string, raw: string, rawName: string, agreed: boolean): Promise<Outcome<{ classId: string }>> {
  if (!agreed) return no("Tick the box to say you agree before you join.");
  const name = tidy(rawName);
  const problem = textProblem(name, "Your name", LIMITS.studentName);
  if (problem) return no(problem);
  const found = await roomByCode(profileId, raw);
  if (!found.ok) return found;
  const mine = await classRepo().membershipsOf(profileId);
  if (mine.some((m) => m.classId === found.room.id)) return { ok: true, classId: found.room.id };
  if (mine.length >= MAX_MEMBERSHIPS) return no(`You can be in ${MAX_MEMBERSHIPS} classes at most. Leave one first.`);
  const added = await classRepo().addMember({ id: crypto.randomUUID(), classId: found.room.id, profileId, name, joinedAt: new Date().toISOString() }, MAX_MEMBERS);
  return added ? { ok: true, classId: found.room.id } : no("This class is full. Ask your teacher.");
}

/** Leaving hides the student and their marks from the teacher at once. Their attempts stay theirs until they come back or delete their account. */
export async function leaveClass(profileId: string, classId: string): Promise<Outcome> {
  if ((await classRepo().getClass(classId))?.schoolId) return no("Your school keeps this class list. You can stop sharing under Who can see my work, or ask your class teacher.");
  await classRepo().removeMember(classId, { profileId });
  return { ok: true };
}

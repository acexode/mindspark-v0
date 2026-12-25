import { forgetSignInAttempts } from "@/lib/server/auth/attempt-store";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { countBeforeDeleting } from "./settle";
import { classRepo } from "./store";

/**
 * An adult leaving: a teacher's own classes and tests go, and with them who was in each and what they scored. What students learnt stays:
 * their answers go into their own practice record first (settle.ts).
 */
export const teacherEraser: ProfileEraser = {
  name: "teacher",
  holdsWhat: "an adult's name, country and agreement to the notice; a teacher's own classes, class codes and tests",
  tables: ["teachers", "classes", "class_tests"],
  erase: async (id) => {
    const rooms = (await classRepo().classesOf(id)).filter((r) => !r.schoolId); // a school keeps its own
    await countBeforeDeleting(await classRepo().testsOf(rooms.map((r) => r.id)));
    await classRepo().removeTeacher(id);
  },
  holds: async (id) => (await classRepo().getTeacher(id)) !== null || (await classRepo().classesOf(id)).length > 0,
};

/** A student leaving: they vanish from every class, with every test they sat in one. */
export const classMemberEraser: ProfileEraser = {
  name: "class-member",
  holdsWhat: "the classes a student joined, the name they joined with, and their class test answers and marks",
  tables: ["class_members", "class_attempts"],
  erase: async (id) => {
    await classRepo().removeStudent(id);
    await forgetSignInAttempts(id);
  },
  holds: async (id) => (await classRepo().membershipsOf(id)).length > 0 || (await classRepo().attemptsBy(id)).length > 0,
};

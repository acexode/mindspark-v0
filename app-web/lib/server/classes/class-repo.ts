import type { ClassMember, ClassRoom, ClassTest, Teacher, TestAttempt } from "@/lib/domain/classes/types";

/**
 * Raw storage of teachers, classes, members, tests and attempts. Two versions agree on this contract: JSON files
 * (file-repo.ts) and the database (db-repo.ts). Who may do what is decided above it (teacher.ts, sitting.ts).
 *
 * Every `change…` is one unit: nothing else can alter that row between the read and the write. Keep the function given
 * to it quick and synchronous. Returning undefined writes nothing.
 */
export type Changer<S, T> = (current: S | null) => { result: T; write?: S };

export interface ClassRepo {
  getTeacher(id: string): Promise<Teacher | null>;
  putTeacher(teacher: Teacher): Promise<void>;
  /** The teacher, every class of theirs, and everything in those classes. */
  removeTeacher(id: string): Promise<void>;

  /** False when the code is taken. */
  insertClass(room: ClassRoom): Promise<boolean>;
  getClass(id: string): Promise<ClassRoom | null>;
  getClasses(ids: string[]): Promise<ClassRoom[]>;
  classByCode(code: string): Promise<ClassRoom | null>;
  classesOf(teacherId: string): Promise<ClassRoom[]>;
  /** False, changing nothing, when the class is gone or its new code is taken. */
  updateClass(id: string, change: (current: ClassRoom) => ClassRoom): Promise<boolean>;
  removeClass(id: string): Promise<void>;

  /** Adds a member; false when they are already in, or the class already has `max`. */
  addMember(member: ClassMember, max: number): Promise<boolean>;
  membersOf(classIds: string[]): Promise<ClassMember[]>;
  membershipsOf(profileId: string): Promise<ClassMember[]>;
  removeMember(classId: string, by: { profileId: string } | { memberId: string }): Promise<boolean>;

  insertTest(test: ClassTest): Promise<void>;
  getTest(id: string): Promise<ClassTest | null>;
  testsOf(classIds: string[]): Promise<ClassTest[]>;
  changeTest<T>(id: string, fn: Changer<ClassTest, T>): Promise<T>;
  removeTest(id: string): Promise<void>;

  /** False when this student already has an attempt: one each, whoever asks twice at once. */
  insertAttempt(attempt: TestAttempt): Promise<boolean>;
  getAttempt(testId: string, profileId: string): Promise<TestAttempt | null>;
  attemptsFor(testIds: string[]): Promise<TestAttempt[]>;
  attemptsBy(profileId: string): Promise<TestAttempt[]>;
  changeAttempt<T>(testId: string, profileId: string, fn: Changer<TestAttempt, T>): Promise<T>;

  /** A student's memberships and attempts, everywhere. */
  removeStudent(profileId: string): Promise<void>;
}

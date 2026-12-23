import type { ClassMember, ClassRoom, ClassTest, Teacher, TestAttempt } from "@/lib/domain/classes/types";

/**
 * Raw storage of teachers, classes, members, tests and attempts. Two versions agree on this contract: JSON files
 * (file-repo.ts) and the database (db-repo.ts). Who may do what is decided above it (teacher.ts, sitting.ts).
 *
 * Every `change…` is one unit: nothing else can alter that row between the read and the write. Keep the function given
 * to it quick and synchronous. Returning undefined writes nothing.
 *
 * Times can change while a test runs, so whatever starts or changes an attempt is given the test as it is at that moment,
 * held still until the write. The test is always locked before its attempts.
 */
export type Changer<S, T> = (current: S | null) => { result: T; write?: S };
export type AttemptChanger<T> = (current: TestAttempt | null, test: ClassTest | null) => { result: T; write?: TestAttempt };
export type SittingsChanger<T> = (test: ClassTest | null, attempts: TestAttempt[]) => { result: T; test?: ClassTest; attempts?: TestAttempt[] };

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

  /** Starts an attempt. Writes nothing when this student already has one: one each, whoever asks twice at once. */
  startAttempt<T>(testId: string, fn: (test: ClassTest | null) => { result: T; write?: TestAttempt }): Promise<T>;
  getAttempt(testId: string, profileId: string): Promise<TestAttempt | null>;
  attemptsFor(testIds: string[]): Promise<TestAttempt[]>;
  attemptsBy(profileId: string): Promise<TestAttempt[]>;
  changeAttempt<T>(testId: string, profileId: string, fn: AttemptChanger<T>): Promise<T>;
  /** Changes a test and any of its attempts together. */
  changeSittings<T>(testId: string, fn: SittingsChanger<T>): Promise<T>;

  /** A student's memberships and attempts, and time given to them, everywhere. */
  removeStudent(profileId: string): Promise<void>;
}

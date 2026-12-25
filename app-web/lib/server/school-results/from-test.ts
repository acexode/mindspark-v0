import "server-only";
import { testState } from "@/lib/domain/classes/schedule";
import { maySee } from "@/lib/domain/schools/sight";
import { testResults } from "@/lib/server/classes/results";
import { classRepo } from "@/lib/server/classes/store";
import type { SheetPass } from "./access";

/** Mindspark class tests that can fill a part. Scores only, and only for someone who may see this subject's tests by name. */
export interface TestToUse {
  id: string;
  title: string;
  closedAt: string;
  /** How many questions it had. */
  outOf: number;
  /** Student on the class list -> right answers. Someone who didn't sit it, or whose account isn't linked, isn't here. */
  right: Record<string, number>;
}

export async function testsToUse(pass: SheetPass, subjectKey: string, now = Date.now()): Promise<TestToUse[]> {
  if (!maySee(pass.viewer, "tests", { classId: pass.klass.id, subjectKey })) return [];
  const [teaching, students] = await Promise.all([pass.repo.teaching({ classId: pass.klass.id }), pass.repo.students({ classId: pass.klass.id })]);
  const room = teaching.find((t) => t.subjectKey === subjectKey)?.roomId;
  if (!room) return [];
  const [tests, members] = await Promise.all([classRepo().testsOf([room]), classRepo().membersOf([room])]);
  const closed = tests.filter((t) => testState(t, now) === "closed").sort((a, b) => b.closesAt.localeCompare(a.closesAt)).slice(0, 12);
  const all = await Promise.all(
    closed.map(async (test): Promise<TestToUse> => {
      const { analysis } = await testResults(test, now);
      const right = Object.fromEntries(
        analysis.students.flatMap((s) => {
          const profileId = members.find((m) => m.id === s.memberId)?.profileId;
          const listed = students.find((x) => x.profileId === profileId);
          return listed ? [[listed.id, s.right] as const] : [];
        }),
      );
      return { id: test.id, title: test.title, closedAt: test.closesAt, outOf: test.questionIds.length, right };
    }),
  );
  return all.filter((t) => t.outOf > 0 && Object.keys(t.right).length > 0);
}

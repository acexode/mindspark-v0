import "server-only";
import { getSubject } from "@/lib/content/loader";
import { testState, type TestState } from "@/lib/domain/classes/schedule";
import type { ClassRoom, ClassTest } from "@/lib/domain/classes/types";
import { testProgress, testResults } from "./results";
import { classRepo } from "./store";

/** What a teacher's home shows: every class in a line, and the tests that want something from them now. */
export interface ClassLine {
  room: ClassRoom;
  subjects: string[];
  students: number;
  /** The newest closed test anyone sat. */
  last: { title: string; average: number } | null;
}

export interface NoticeLine {
  test: ClassTest;
  className: string;
  state: TestState;
  /** Handed in and class size while open; the average once closed. */
  handedIn: number;
  students: number;
  average: number | null;
  /** Students still in extra time after the class's results came out. */
  working: number;
}

const FRESH_MS = 7 * 24 * 60 * 60_000;

export const subjectNames = (ids: readonly string[]) => ids.flatMap((id) => getSubject(id)?.name ?? []);

export async function teacherHome(teacherId: string, now = Date.now()): Promise<{ classes: ClassLine[]; notices: NoticeLine[] }> {
  const repo = classRepo();
  const rooms = await repo.classesOf(teacherId);
  const ids = rooms.map((r) => r.id);
  const [members, tests] = await Promise.all([repo.membersOf(ids), repo.testsOf(ids)]);

  const classes = await Promise.all(
    rooms.map(async (room): Promise<ClassLine> => {
      const closed = tests.filter((t) => t.classId === room.id && testState(t, now) === "closed").sort((a, b) => b.closesAt.localeCompare(a.closesAt));
      let last: ClassLine["last"] = null;
      for (const test of closed.slice(0, 3)) {
        const { analysis } = await testResults(test, now);
        if (analysis.students.length === 0) continue;
        last = { title: test.title, average: analysis.average };
        break;
      }
      return { room, subjects: subjectNames(room.subjectIds), students: members.filter((m) => m.classId === room.id).length, last };
    }),
  );

  const wanted = tests.filter((t) => testState(t, now) !== "closed" || now - Date.parse(t.closesAt) < FRESH_MS);
  const notices = await Promise.all(
    wanted.map(async (test): Promise<NoticeLine> => {
      const state = testState(test, now);
      const running = state === "open" || state === "closing";
      const progress = running ? await testProgress(test, now) : [];
      const analysis = state === "closed" ? (await testResults(test, now)).analysis : null;
      return {
        test,
        className: rooms.find((r) => r.id === test.classId)?.name ?? "",
        state,
        handedIn: analysis ? analysis.students.length : progress.filter((p) => p.state === "handed-in").length,
        students: analysis ? analysis.students.length + analysis.absent.length + analysis.working.length : progress.length,
        average: analysis && analysis.students.length > 0 ? analysis.average : null,
        working: analysis?.working.length ?? 0,
      };
    }),
  );
  const order: Record<TestState, number> = { open: 0, closing: 0, closed: 1, scheduled: 2, draft: 3 };
  return { classes, notices: notices.sort((a, b) => order[a.state] - order[b.state] || b.test.closesAt.localeCompare(a.test.closesAt)).slice(0, 6) };
}

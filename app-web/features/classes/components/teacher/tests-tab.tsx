import Link from "next/link";
import { CaretRight, Plus } from "@phosphor-icons/react/dist/ssr";
import { showClassCode } from "@/lib/domain/classes/code";
import { plural } from "@/lib/domain/classes/labels";
import { waitingUntil } from "@/lib/domain/classes/extra-time";
import { clockWords, dayWords, testState, whenWords } from "@/lib/domain/classes/schedule";
import type { ClassRoom, ClassTest } from "@/lib/domain/classes/types";
import { StateTag } from "./state-tag";

interface Props {
  room: ClassRoom;
  tests: ClassTest[];
  students: number;
  /** Averages of closed tests someone took. */
  averages: Record<string, number>;
  now: number;
}

/** A class with nobody in it: the join steps come before any test. */
export function EmptyClass({ room }: { room: ClassRoom }) {
  if (room.schoolId) {
    return (
      <div className="tch-empty">
        <h2>No students here yet</h2>
        <p>Your school adds them. Each one appears once they have logged in and agreed to what their teachers see. You can have a test ready for that day.</p>
        <Link className="btn btn--primary" href={`/teach/classes/${room.id}/tests/new`}>
          Prepare a test
        </Link>
      </div>
    );
  }
  return (
    <div className="tch-empty">
      <h2>Get your students in</h2>
      <p>Put the code on the board at the start of a lesson. It takes a class about five minutes.</p>
      <ol className="tch-steps">
        <li>Each student opens Mindspark and logs in. A new student makes an account first.</li>
        <li>
          They choose <b>Classes</b> in the menu and type <b className="tch-code-inline">{showClassCode(room.code)}</b>.
        </li>
        <li>They read what you will see, agree, and appear in your list.</li>
      </ol>
      <div className="tch-form__actions">
        <Link className="btn btn--primary" href={`/teach/classes/${room.id}/code`}>
          Show the code on the board
        </Link>
        <Link className="btn btn--secondary" href={`/teach/classes/${room.id}/tests/new`}>
          Prepare a test meanwhile
        </Link>
      </div>
    </div>
  );
}

function timing(test: ClassTest, now: number): string {
  const state = testState(test, now);
  if (state === "draft") return "Not set yet";
  if (state === "scheduled") return `Opens ${whenWords(test.opensAt, now)}`;
  if (state === "closed") return `Closed ${dayWords(test.closesAt)}`;
  const waiting = waitingUntil(test, now);
  return waiting ? `Extra time until ${clockWords(new Date(waiting).toISOString())}` : `Closes ${whenWords(test.closesAt, now)}`;
}

export function TestsTab({ room, tests, students, averages, now }: Props) {
  if (students === 0 && tests.length === 0) return <EmptyClass room={room} />;
  const newest = [...tests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <section className="tch-section" aria-labelledby="tests-title">
      <div className="tch-section__head">
        <h2 id="tests-title">Tests</h2>
        {tests.length > 0 && (
          <Link className="btn btn--primary" href={`/teach/classes/${room.id}/tests/new`}>
            <Plus size={18} weight="bold" aria-hidden /> New test
          </Link>
        )}
      </div>
      {tests.length === 0 ? (
        <div className="tch-empty">
          <h3>Set your first test</h3>
          <p>Choose a topic you have just finished. Ten questions in fifteen minutes is a good start: long enough to show who has it, short enough to talk through in the same lesson.</p>
          <Link className="btn btn--primary" href={`/teach/classes/${room.id}/tests/new`}>
            Make a test
          </Link>
        </div>
      ) : (
        <ul className="tch-tests">
          {newest.map((t) => (
            <li key={t.id}>
              <Link href={`/teach/classes/${room.id}/tests/${t.id}`}>
                <span className="tch-tests__what">
                  <b>{t.title}</b>
                  <span>
                    {plural(t.questionIds.length, "question")}
                    {t.status === "set" && `, ${t.minutes} minutes`}
                  </span>
                </span>
                <span className="tch-tests__when">{timing(t, now)}</span>
                <span className="tch-tests__mark num">{averages[t.id] !== undefined && <>{averages[t.id]}% <small>average</small></>}</span>
                <StateTag state={testState(t, now)} />
                <CaretRight size={16} weight="bold" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import Link from "next/link";
import { showClassCode } from "@/lib/domain/classes/code";

/** A teacher with no class yet: what will happen, on the board their students will copy from. */
export function FirstClass() {
  return (
    <section className="tch-first" aria-labelledby="first-title">
      <div className="tch-first__board">
        <h2 id="first-title">Start with one class</h2>
        <p>Give it a name and we give you a code. Your students copy it from the board, and they are in.</p>
        <div className="tch-first__sample" aria-hidden="true">
          <span>Our class code</span>
          <b>{showClassCode("KHM4R7")}</b>
        </div>
        <Link className="btn btn--lg tch-chalk-btn" href="/teach/classes/new">
          Make your first class
        </Link>
      </div>
      <ol className="tch-first__steps">
        <li>
          <b>Students join with the code</b>
          <span>From their own Mindspark account, on any phone or laptop. You see only the name they join with.</span>
        </li>
        <li>
          <b>You set a timed test</b>
          <span>Pick the topics. We choose reviewed questions, you check them with the answers, and swap any you don&apos;t like.</span>
        </li>
        <li>
          <b>You see who needs help</b>
          <span>It marks itself. You get the questions most missed, what to teach again, and who to sit with.</span>
        </li>
      </ol>
    </section>
  );
}

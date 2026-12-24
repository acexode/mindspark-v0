import { showClassCode } from "@/lib/domain/classes/code";
import { invitePath } from "@/lib/domain/invites/invite";

/** Guests: marks have to belong to somebody who can log back in. */
export function ClassesGate({ code }: { code?: string }) {
  // With a code, both ways go through its link, which keeps it until they are signed in. A plain link: it sets a cookie, so it must not be fetched ahead.
  const go = (to: "signup" | "login") => (code ? `${invitePath({ kind: "class", code })}?to=${to}` : `/${to}`);
  return (
    <section className="page utme">
      <div className="card utme-gate">
        <div className="utme-gate__copy">
          <span className="eyebrow">Classes</span>
          <h1>Join your teacher&apos;s class</h1>
          <p>Your teacher has to know whose marks they are, so this needs an account. What you&apos;ve done as a guest comes with you when you sign up.</p>
          <div className="cls-gate__actions">
            <a className="btn btn--primary btn--lg" href={go("signup")}>
              Create your account
            </a>
            <a className="btn btn--secondary btn--lg" href={go("login")}>
              I have an account
            </a>
          </div>
          {code && <p>We&apos;ll keep your class code, {showClassCode(code)}, and bring you back to it once you&apos;re in.</p>}
        </div>
        <div className="utme-gate__art">
          <ol>
            <li>
              <span>
                <b>Join with a code</b>
                Your teacher puts it on the board.
              </span>
            </li>
            <li>
              <span>
                <b>Take the tests they set</b>
                Timed, one try each, and marked for you.
              </span>
            </li>
            <li>
              <span>
                <b>See where you went wrong</b>
                Every question explained once the test closes.
              </span>
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
}

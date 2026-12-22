import Link from "next/link";

/** Guests: marks have to belong to somebody who can log back in. */
export function ClassesGate({ code }: { code?: string }) {
  return (
    <section className="page utme">
      <div className="card utme-gate">
        <div className="utme-gate__copy">
          <span className="eyebrow">Classes</span>
          <h1>Join your teacher&apos;s class</h1>
          <p>Your teacher has to know whose marks they are, so this needs an account. What you&apos;ve done as a guest comes with you when you sign up.</p>
          <div className="cls-gate__actions">
            <Link className="btn btn--primary btn--lg" href="/signup">
              Create your account
            </Link>
            <Link className="btn btn--secondary btn--lg" href="/login">
              I have an account
            </Link>
          </div>
          {code && <p>Keep your class code to hand: {code}. You&apos;ll type it in Classes once you&apos;re in.</p>}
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

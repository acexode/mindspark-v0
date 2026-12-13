import Link from "next/link";

/** Shown to a guest SS2/SS3 student: UTME prep keeps a plan and a promise, so it needs an account. */
export function UtmeGate() {
  return (
    <section className="page utme">
      <div className="card utme-gate">
        <div className="utme-gate__copy">
          <span className="eyebrow">UTME prep</span>
          <h1>Aim for 220. Get a plan that knows how.</h1>
          <p>
            UTME prep follows your progress for months, right up to exam day, so it needs an account. Your guest progress comes with you when you sign up.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            <Link className="btn btn--primary btn--lg" href="/signup">
              Create your account
            </Link>
            <Link className="btn btn--secondary btn--lg" href="/login">
              I have an account
            </Link>
          </div>
        </div>
        <div className="utme-gate__art">
          <ol>
            <li>
              <span>
                <b>A 40-minute diagnostic</b>
                Shows which subjects carry your score.
              </span>
            </li>
            <li>
              <span>
                <b>A daily set built for you</b>
                The topics that earn the most marks for your time.
              </span>
            </li>
            <li>
              <span>
                <b>Full 2-hour mocks</b>
                180 questions in JAMB&apos;s layout, marked as you go.
              </span>
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
}

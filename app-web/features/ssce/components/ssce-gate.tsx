import Link from "next/link";

/** Shown to a guest SS2/SS3 student: SSCE prep keeps marks for months, so it needs an account. */
export function SsceGate() {
  return (
    <section className="page utme">
      <div className="card utme-gate">
        <div className="utme-gate__copy">
          <span className="eyebrow">WAEC and NECO prep</span>
          <h1>Five credits. Practise every paper that earns them.</h1>
          <p>
            Your marks build up over months, right up to the exam, so this needs an account. Your guest progress comes with you when you sign up.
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
                <b>Objective papers, timed</b>
                Laid out like WAEC&apos;s, marked the moment you submit.
              </span>
            </li>
            <li>
              <span>
                <b>Theory, marked point by point</b>
                Write your answer, then check it against the marking guide.
              </span>
            </li>
            <li>
              <span>
                <b>A grade for every subject</b>
                See which subjects are at credit and which need work.
              </span>
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
}

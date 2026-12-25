import Link from "next/link";

/** Shown to a guest in an IGCSE class: marks build up over months, so this needs an account. */
export function IgcseGate() {
  return (
    <section className="page ig-gate">
      <h1>Practise papers the way they are marked</h1>
      <p>Paper 2 without a calculator and Paper 4 with one, 100 marks each. Your marks build up over months, right up to the exam, so this needs an account. What you have done as a guest comes with you.</p>
      <ul>
        <li>Work on paper as you will in the exam, then type only your answers.</li>
        <li>See the full working, and give yourself the method marks you earned.</li>
        <li>Find out which parts of the syllabus are costing you marks.</li>
      </ul>
      <div className="ig-actions">
        <Link className="btn btn--primary btn--lg" href="/signup">
          Create your account
        </Link>
        <Link className="btn btn--secondary btn--lg" href="/login">
          I have an account
        </Link>
      </div>
    </section>
  );
}

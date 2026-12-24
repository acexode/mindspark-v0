import Link from "next/link";
import { CodeForm } from "./code-form";

/** "How would you like to add your child?" The code first: most children already have an account. */
export function AddWays({ title }: { title: string }) {
  return (
    <>
      <header className="fam-head">
        <h1>{title}</h1>
        <p>How would you like to add your child?</p>
      </header>
      <div className="fam-ways">
        <section>
          <h2>I have a code</h2>
          <p>Your child makes one in Mindspark, under Profile, then Parents. Their school may have given you one on paper.</p>
          <CodeForm />
        </section>
        <section>
          <h2>Make my child&apos;s account</h2>
          <p>For a child at secondary school who isn&apos;t on Mindspark yet. It takes two minutes, and it&apos;s nicest to do together.</p>
          <Link href="/family/add/new" className="btn btn--secondary">
            Make their account
          </Link>
        </section>
      </div>
      <p className="fam-foot">A university student makes their own account, then gives you a code.</p>
    </>
  );
}

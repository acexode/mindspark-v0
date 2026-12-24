import Link from "next/link";
import type { Route } from "next";
import { OnceOnly } from "./once-only";

/** The account is made: what to write down, and what happens at the first log-in. */
export function LogInSlip({ childId, name, username, oneTime }: { childId: string; name: string; username: string; oneTime: string | null }) {
  return (
    <div className="fam-new" role="status">
      <header className="fam-head">
        <h1>{name}&apos;s account is ready</h1>
        <p>{oneTime ? "Write these down now. We can't show the password again, though you can always make another." : "They can log in on any phone or computer with what you just chose."}</p>
      </header>
      <OnceOnly username={username} password={oneTime} />
      <p className="fam-note">
        {oneTime ? `The first time ${name} logs in, they choose their own password and read the privacy notice.` : `The first time ${name} logs in, they read the privacy notice for themselves.`} Then they can start.
      </p>
      <Link href={`/family/${childId}` as Route} className="btn btn--primary btn--lg btn--block">
        Go to {name}&apos;s page
      </Link>
    </div>
  );
}

import { invitePath } from "@/lib/domain/invites/invite";
import { showInviteCode } from "@/lib/domain/schools/codes";

/** A guest with a school's code. Both ways go through the code's own link, which keeps it until they are in. */
export function SchoolGate({ code }: { code?: string }) {
  const go = (to: "signup" | "login") => (code ? `${invitePath({ kind: "school", code })}?to=${to}` : `/${to}`);
  return (
    <section className="page cls">
      <header className="cls-head">
        <h1>Join your school</h1>
        <p>
          Your place in the class has to belong to an account you can log back in to. {code && <>We&apos;ll keep your code, {showInviteCode(code)}, and bring you back to it.</>}
        </p>
      </header>
      <div className="sl-actions">
        <a className="btn btn--primary btn--lg" href={go("login")}>
          I have an account
        </a>
        <a className="btn btn--secondary btn--lg" href={go("signup")}>
          Create one
        </a>
      </div>
      <p className="cls-quiet">Does your slip have a username and password on it? Then you don&apos;t need this code: log in with those.</p>
    </section>
  );
}

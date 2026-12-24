import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { logOut } from "@/features/auth/server/actions";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { JoinAsMe, JoinAsNew } from "@/features/schools/components/join-forms";
import { placeWords } from "@/lib/domain/schools/names";
import { adultAccess } from "@/lib/server/adults/access";
import { requestIp } from "@/lib/server/auth/request-context";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";
import { lookAtStaffInvite } from "@/lib/server/schools/staff-invite";

export const metadata = { title: "Join your school — Mindspark" };
export const dynamic = "force-dynamic";

/** What a staff invitation opens. Anyone may look: it says which school and who sent it, and joins nothing until they say so. */
export default async function StaffInvitationPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  if (!schoolsAvailable()) notFound();
  const code = String((await searchParams).code ?? "").trim();
  const access = await adultAccess();
  // Theirs to do first, whatever brought them. The invitation is kept meanwhile, and they come back to it.
  if (!access.ok && access.reason === "password") redirect("/new-password");
  if (!access.ok && access.reason === "notice") redirect("/privacy/agree?next=/start");

  if (!access.ok && access.reason === "student") {
    return (
      <Card title="This invitation is for a member of staff">
        <p className="text-secondary">You&apos;re logged in to a student&apos;s account, which can&apos;t work at a school. If the invitation is yours, log out and open the link again. Nothing in the student&apos;s account changes.</p>
        <LogOut label="Log out" />
      </Card>
    );
  }
  if (!code) return <TypeCode />;

  const look = await lookAtStaffInvite(code, access.ok ? access.adult.id : await requestIp());
  if (!look.ok) return <TypeCode problem={look.message} />;
  const { invitation } = look;
  const { school } = invitation;
  const there = access.ok ? (await workplacesOf(access.adult.id)).find((w) => w.school.id === school.id) : undefined;
  if (there) {
    return (
      <Card title={`You already work at ${school.name}`}>
        <p className="text-secondary">You don&apos;t need this invitation. It still works for the person it was meant for.</p>
        <Link href="/start" className="btn btn--primary">
          Go to Mindspark
        </Link>
      </Card>
    );
  }
  return (
    <Card title={`${school.name} invites you to join its staff`}>
      <dl className="sch-invited">
        <div>
          <dt>School</dt>
          <dd>
            {school.name}, {placeWords(school)}
          </dd>
        </div>
        <div>
          <dt>Sent by</dt>
          <dd>{invitation.from}</dd>
        </div>
        <div>
          <dt>You join as</dt>
          <dd>{invitation.as}</dd>
        </div>
      </dl>
      {access.ok ? (
        <>
          <p className="text-secondary">You&apos;re logged in as {access.adult.name}. Joining adds the school to this account. Anything you have already stays as it is.</p>
          <JoinAsMe code={invitation.code} name={access.adult.name} />
          <LogOut label={`Not ${access.adult.name}? Log out`} />
        </>
      ) : (
        <JoinAsNew code={invitation.code} name={invitation.name} />
      )}
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <PublicFrame homeHref="/">
      <div className="pv-card pv-agree">
        <h1 className="heading-2">{title}</h1>
        {children}
      </div>
    </PublicFrame>
  );
}

function LogOut({ label }: { label: string }) {
  return (
    <form action={logOut} className="pv-agree__out">
      <button type="submit" className="btn btn--ghost">
        {label}
      </button>
    </form>
  );
}

function TypeCode({ problem }: { problem?: string }) {
  return (
    <Card title="Join your school">
      <p className="text-secondary">Type the ten letters and numbers from your invitation. It works once, for seven days.</p>
      <form className="pv-agree__form" action="/invited/staff">
        <div className="field">
          <label className="field__label" htmlFor="staff-code">
            Invitation code
          </label>
          <input id="staff-code" name="code" className={problem ? "input is-error" : "input"} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} required aria-invalid={problem ? true : undefined} aria-describedby={problem ? "staff-code-error" : undefined} />
          {problem && (
            <p id="staff-code-error" className="field__error" role="alert">
              {problem}
            </p>
          )}
        </div>
        <button type="submit" className="btn btn--primary btn--lg btn--block">
          Find my school
        </button>
      </form>
    </Card>
  );
}

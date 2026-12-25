import { notFound, redirect } from "next/navigation";
import { AcceptForm } from "@/features/family/components/accept-form";
import { CodeForm } from "@/features/family/components/code-form";
import { SeesList } from "@/features/family/components/sees-list";
import { logOut } from "@/features/auth/server/actions";
import { LeaveForm } from "@/features/offline/components/leave-form";
import { deviceOwner } from "@/lib/server/offline/owner";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { invitePath } from "@/lib/domain/invites/invite";
import { readInviteCode } from "@/lib/domain/schools/codes";
import { adultAccess, sendAway } from "@/lib/server/adults/access";
import { guardianLink } from "@/lib/server/adults/guardians";
import { currentAccount } from "@/lib/server/auth";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { requestIp } from "@/lib/server/auth/request-context";
import { lookAtFamilyCode, type FamilyInvite } from "@/lib/server/family/link";
import { keptInvite } from "@/lib/server/invites/keep";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "A code for a parent — Mindspark", robots: { index: false } };
export const dynamic = "force-dynamic";

const Frame = ({ children }: { children: React.ReactNode }) => (
  <div data-level="family">
    <PublicFrame homeHref="/">
      <div className="pv-card fam-invite">{children}</div>
    </PublicFrame>
  </div>
);

/** What a parent's code opens. Anyone may look; it says a first name and no more, and links nobody until an adult says yes. */
export default async function InvitedFamilyPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  if (!schoolsAvailable()) notFound();
  const raw = String((await searchParams).code ?? "").slice(0, 40);
  if (!raw) return <Ask />;
  const code = readInviteCode(raw);
  if (!code) return <Ask error="That doesn't look like a whole code. Check it against the paper or the message." />;

  const account = await currentAccount();
  if (account && !isAdultRole(account.role)) return <ForStudent />;

  const access = await adultAccess();
  if (!access.ok && access.reason !== "signed-out") {
    // The code is put somewhere safe first, so they come back to it once that is done.
    const kept = await keptInvite();
    if (kept?.kind !== "family" || kept.code !== code) redirect(invitePath({ kind: "family", code }));
    sendAway(access.reason);
  }
  const look = await lookAtFamilyCode(code, access.ok ? access.adult.id : await requestIp());
  if (!look.ok) return <Ask error={look.message} />;
  if (access.ok && (await guardianLink(access.adult.id, look.invite.childId))) redirect(`/family/${look.invite.childId}`);
  return (
    <Frame>
      <Whose invite={look.invite} />
      {access.ok ? <AcceptForm code={code} name={look.invite.childName} consent={look.invite.level === "secondary"} /> : <GetIn code={code} />}
    </Frame>
  );
}

function Whose({ invite: { childName, level, fromSchool } }: { invite: FamilyInvite }) {
  return (
    <>
      <h1>This code links you to {childName} as a parent or guardian</h1>
      <p className="text-secondary">
        {fromSchool ? `It was printed by ${childName}'s school.` : `${childName} made it on their own Mindspark.`} It works once. If {childName} isn&apos;t your child, close this page: nothing has been linked.
      </p>
      {level === "secondary" ? (
        <SeesList title="What you'll see" />
      ) : (
        <p className="fam-aside">
          {childName} is a university student, so they choose what you see. At first that is nothing. They can share their study days, results or report with you, and change it whenever they like.
        </p>
      )}
    </>
  );
}

/** Plain links rather than Next's: these keep the code in a cookie, so they mustn't be opened ahead of time. */
function GetIn({ code }: { code: string }) {
  const path = invitePath({ kind: "family", code });
  return (
    <div className="fam-form">
      <a className="btn btn--primary btn--lg btn--block" href={`${path}?to=signup`}>
        Create a parent account
      </a>
      <a className="btn btn--secondary btn--lg btn--block" href={`${path}?to=login`}>
        I have one: log in
      </a>
      <p className="field__hint">We&apos;ll keep the code for you.</p>
    </div>
  );
}

function Ask({ error }: { error?: string }) {
  return (
    <Frame>
      <h1>Link to your child</h1>
      <p className="text-secondary">Type the code your child gave you, or the one on the slip from their school.</p>
      <CodeForm error={error} />
      <p className="field__hint">Your child can make a new code from their Profile, under Parents.</p>
    </Frame>
  );
}

async function ForStudent() {
  return (
    <Frame>
      <h1>This code is for a parent</h1>
      <p className="text-secondary">You&apos;re logged in with a student account, so it can&apos;t be used here. Send the link to your parent or guardian to open on their own phone. If they&apos;re using this one, log out first, then open the link again.</p>
      <a className="btn btn--primary btn--lg btn--block" href="/home">
        Back to my work
      </a>
      <LeaveForm action={logOut} owner={await deviceOwner()}>
        <button type="submit" className="btn btn--ghost btn--block">
          Log out
        </button>
      </LeaveForm>
    </Frame>
  );
}

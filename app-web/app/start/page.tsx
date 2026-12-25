import Link from "next/link";
import { redirect } from "next/navigation";
import { logOut } from "@/features/auth/server/actions";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";
import { schoolsAvailable, schoolsCanSignUp } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";

export const metadata = { title: "Mindspark" };
export const dynamic = "force-dynamic";

/** Sends an adult to where they belong. Someone with no school and no children yet is told how to get to either. */
export default async function StartPage() {
  const { adult, account } = await requireAdult();
  const [first] = await areasOf(account);
  if (first) redirect(first.href);
  const refused = schoolsAvailable() ? (await workplacesOf(adult.id)).filter(({ school }) => school.status === "refused").map(({ school }) => school.name) : [];
  return (
    <PublicFrame
      homeHref="/start"
      action={
        <Link href="/account" className="btn btn--ghost btn--sm">
          Your account
        </Link>
      }
    >
      <div className="pv-card pv-agree">
        <h1 className="heading-2">Welcome, {adult.name}</h1>
        {refused.length > 0 && (
          <p className="banner banner--info">
            <span>
              We couldn&apos;t confirm {refused.join(" or ")} by phone, so it isn&apos;t open. If that&apos;s a mistake, sign it up again with a number we can reach the school on.
            </span>
          </p>
        )}
        <p className="text-secondary">You aren&apos;t linked to a school or a child yet.</p>
        <ul className="sch-ways">
          <li>
            <b>You work at a school</b>
            <span>Open the invitation its administrator sent you, or type its code.</span>
            {schoolsAvailable() && <Link href="/invited/staff">Type a code</Link>}
          </li>
          {schoolsAvailable() && (
            <>
              <li>
                <b>You&apos;re a parent</b>
                <span>Link your child with the code from them or their school.</span>
                <Link href="/family/add">Add a child</Link>
              </li>
              {schoolsCanSignUp() && (
                <li>
                  <b>You run a school</b>
                  <span>Sign it up. We phone the school before it opens.</span>
                  <Link href="/start/school">Add a school</Link>
                </li>
              )}
            </>
          )}
        </ul>
        <form action={logOut} className="pv-agree__out">
          <button type="submit" className="btn btn--ghost">
            Log out
          </button>
        </form>
      </div>
    </PublicFrame>
  );
}

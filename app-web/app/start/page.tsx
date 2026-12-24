import Link from "next/link";
import { redirect } from "next/navigation";
import { HandWaving } from "@phosphor-icons/react/dist/ssr";
import { logOut } from "@/features/auth/server/actions";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";

export const metadata = { title: "Mindspark" };
export const dynamic = "force-dynamic";

/** Sends an adult to where they belong. Someone with no school and no children yet is told how to get to either. */
export default async function StartPage() {
  const { adult, account } = await requireAdult();
  const [first] = await areasOf(account);
  if (first) redirect(first.href);
  return (
    <PublicFrame homeHref="/start">
      <div className="pv-card pv-agree">
        <span className="pv-card__icon" aria-hidden>
          <HandWaving size={28} weight="duotone" />
        </span>
        <h1 className="heading-2">Welcome, {adult.name}</h1>
        <p className="text-secondary">
          You aren&apos;t linked to a child or a school yet. If you&apos;re a parent, add your child. If you work at a school, open the invitation its administrator sent you.
        </p>
        <Link href="/family/add" className="btn btn--primary btn--block">
          Add my child
        </Link>
        <form action={logOut} className="pv-agree__out">
          <button type="submit" className="btn btn--secondary">
            Log out
          </button>
        </form>
      </div>
    </PublicFrame>
  );
}

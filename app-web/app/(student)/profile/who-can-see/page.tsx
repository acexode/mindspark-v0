import Link from "next/link";
import { after } from "next/server";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { BackLink } from "@/features/school-lists/components/back-link";
import { StartAtTop } from "@/features/school-lists/components/start-at-top";
import { WhoCanSeeView } from "@/features/school-lists/components/who-can-see";
import { currentAccount, currentProfileId } from "@/lib/server/auth";
import { whoCanSee } from "@/lib/server/school-lists/who";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { markSeen } from "@/lib/server/schools/log";

export const metadata = { title: "Who can see my work — Mindspark" };

export default async function WhoCanSeePage({ searchParams }: { searchParams: Promise<{ joined?: string }> }) {
  const [profileId, account] = await Promise.all([currentProfileId(), currentAccount()]);
  const who = profileId ? await whoCanSee(profileId) : { schools: [], parents: [], teachers: [], happened: [] };
  // Shown as new this once; next time it is old news.
  if (profileId && who.happened.some((h) => h.isNew)) after(() => markSeen(profileId));
  return (
    <section className="page ms-who">
      <StartAtTop />
      <BackLink href="/profile">Profile</BackLink>
      <header className="cls-head">
        <h1>Who can see my work</h1>
        <p>Every person who can see something of yours, and exactly what. Anyone not listed here sees nothing.</p>
      </header>
      {(await searchParams).joined === "1" && who.schools.length > 0 && (
        <p className="banner banner--success" role="status">
          <CheckCircle size={20} weight="fill" aria-hidden /> You&apos;re in {who.schools[0]!.className} at {who.schools[0]!.name}. Tests your teachers set will show on your home page.
        </p>
      )}
      <WhoCanSeeView who={who} parentsHref={schoolsAvailable() && account ? "/profile/parents" : null} />
      {schoolsAvailable() && account && who.schools.length === 0 && (
        <p className="cls-quiet">
          Got a slip from your school? <Link href="/my-school/join">Enter its code</Link>
        </p>
      )}
    </section>
  );
}

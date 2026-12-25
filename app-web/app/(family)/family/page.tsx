import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle, Plus } from "@phosphor-icons/react/dist/ssr";
import { ChildCard } from "@/features/family/components/child-card";
import { NoticeBoard } from "@/features/notices/components/notice-board";
import { AddWays } from "@/features/family/components/add-ways";
import { requireAdult } from "@/lib/server/adults/access";
import { familyCards } from "@/lib/server/family/view";
import { noticesOf } from "@/lib/server/notices/read";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "Your family — Mindspark" };

const DONE = { deleted: "The account has been deleted, with everything in it.", unlinked: "You're no longer linked. You can't see that child's progress any more." } as const;

export default async function FamilyPage({ searchParams }: { searchParams: Promise<{ deleted?: string; unlinked?: string }> }) {
  const { adult } = await requireAdult();
  if (!schoolsAvailable()) notFound();
  const [cards, notices, query] = await Promise.all([familyCards(adult), noticesOf(adult.id, "parent"), searchParams]);
  const done = query.deleted ? DONE.deleted : query.unlinked ? DONE.unlinked : null;

  return (
    <section className="page fam">
      {done && (
        <p className="banner banner--success" role="status">
          <CheckCircle size={20} aria-hidden /> {done}
        </p>
      )}
      {cards.length === 0 ? (
        <AddWays title={`Welcome, ${adult.name}`} />
      ) : (
        <>
          <h1 className="sr-only">Your family</h1>
          {notices.now.length > 0 && <NoticeBoard notices={notices} />}
          <header className="fam-head">
            <h2>The last 7 days</h2>
          </header>
          <div className="fam-children">
            {cards.map((card) => (
              <ChildCard key={card.id} card={card} />
            ))}
          </div>
          {notices.now.length === 0 && <NoticeBoard notices={notices} />}
          <Link href="/family/add" className="btn btn--secondary fam-add">
            <Plus size={18} aria-hidden /> Add another child
          </Link>
        </>
      )}
    </section>
  );
}

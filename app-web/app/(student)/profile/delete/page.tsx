import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { DeleteFlow, type DeleteHoldings } from "@/features/privacy/components/delete-flow";
import { currentAccount } from "@/lib/server/auth";
import { holdingsOf } from "@/lib/server/portable/transfer";
import { currentSessionId } from "@/lib/server/profile/store";

export const metadata = { title: "Delete my account — Mindspark" };

/** Delete my account: offer the download, then confirm with the password (a guest ticks a box), then delete. */
export default async function DeleteAccountPage() {
  const account = await currentAccount();
  const profileId = await currentSessionId();
  const held = profileId ? await holdingsOf(profileId) : null;
  const holdings: DeleteHoldings = {
    answers: held?.profile ? Object.values(held.profile.answeredQuestionIds ?? {}).reduce((sum, ids) => sum + ids.length, 0) : 0,
    lessons: held?.profile ? Object.keys(held.profile.visitedSubtopicIds ?? {}).length : 0,
    materials: held?.materials ?? 0,
    sessions: held?.sessions ?? 0,
  };

  return (
    <section className="page pv-delete-page">
      <Link href="/profile#your-data" className="mem-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Profile
      </Link>
      <DeleteFlow
        account={account ? { signInName: account.kind === "username" ? `@${account.signInName}` : account.signInName } : null}
        holdings={holdings}
      />
    </section>
  );
}

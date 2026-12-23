import { redirect } from "next/navigation";
import { MistakeReview } from "@/features/mistakes/components/mistake-review";
import { withoutRunningTest } from "@/lib/server/classes/held-back";
import { buildReviewSet } from "@/lib/server/mistakes/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Review mistakes — Mindspark" };

/** Answer keys never leave the server here: buildReviewSet sends toPublicQuestion only. */
export default async function MistakeReviewPage() {
  const profile = await readProfileOrDefault();
  const items = buildReviewSet(await withoutRunningTest(profile));
  if (items.length === 0) redirect("/mistakes");
  return (
    <section className="page">
      <MistakeReview items={items} />
    </section>
  );
}

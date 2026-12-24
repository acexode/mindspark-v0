import { notFound } from "next/navigation";
import { AddWays } from "@/features/family/components/add-ways";
import { requireAdult } from "@/lib/server/adults/access";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "Add a child — Mindspark" };

export default async function AddChildPage() {
  await requireAdult();
  if (!schoolsAvailable()) notFound();
  return (
    <section className="page fam">
      <AddWays title="Add a child" />
    </section>
  );
}

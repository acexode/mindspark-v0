import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { NewChildForm } from "@/features/family/components/new-child-form";
import { requireAdult } from "@/lib/server/adults/access";
import { classChoices } from "@/lib/server/family/make-child";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "Make your child's account — Mindspark" };

export default async function NewChildPage() {
  const { adult } = await requireAdult();
  if (!schoolsAvailable()) notFound();
  return (
    <section className="page fam">
      <BackLink href="/family/add">Add a child</BackLink>
      <NewChildForm classes={classChoices(adult.country)} />
    </section>
  );
}

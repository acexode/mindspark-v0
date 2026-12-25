import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { AddSchoolForm } from "@/features/schools/components/school-sign-up-form";
import { countryChoice } from "@/features/schools/country-choice";
import { openCountries } from "@/lib/content/countries";
import { requireAdult } from "@/lib/server/adults/access";
import { schoolsCanSignUp } from "@/lib/server/schools/available";

export const metadata = { title: "Add a school — Mindspark" };
export const dynamic = "force-dynamic";

export default async function AddSchoolPage() {
  if (!schoolsCanSignUp()) notFound();
  const { adult } = await requireAdult();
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
        <h1 className="heading-2">Add a school you run</h1>
        <p className="text-secondary">
          You&apos;ll be its first administrator, as {adult.name}. You can start setting it up at once. We phone the school before it can invite staff or add students.
        </p>
        <AddSchoolForm countries={openCountries().map(countryChoice)} />
      </div>
    </PublicFrame>
  );
}

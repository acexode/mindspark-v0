import { notFound } from "next/navigation";
import { SchoolSignUpForm } from "@/features/schools/components/school-sign-up-form";
import { countryChoice } from "@/features/schools/country-choice";
import { openCountries } from "@/lib/content/countries";
import { schoolsCanSignUp } from "@/lib/server/schools/available";

export const metadata = { title: "Sign your school up — Mindspark" };

export default function SchoolSignUpPage() {
  if (!schoolsCanSignUp()) notFound();
  return <SchoolSignUpForm countries={openCountries().map(countryChoice)} />;
}

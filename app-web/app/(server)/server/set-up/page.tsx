import Link from "next/link";
import { redirect } from "next/navigation";
import { Desktop } from "@phosphor-icons/react/dist/ssr";
import { AuthPanel } from "@/features/auth/components/auth-panel";
import { SetUpForm } from "@/features/school-server/components/set-up-form";
import { countryChoice } from "@/features/schools/country-choice";
import { openCountries } from "@/lib/content/countries";
import { needsSettingUp, onThisComputer } from "@/lib/server/hub/access";

export const metadata = { title: "Set up the school's server — Mindspark" };

/** Only while there is no school, and only on the computer itself: the first person here becomes the administrator. */
export default async function SetUpPage() {
  if (!(await needsSettingUp())) redirect("/");
  const here = await onThisComputer();
  return (
    <div className="auth-split">
      <AuthPanel />
      <main className="auth-main">
        {here ? (
          <SetUpForm countries={openCountries().map(countryChoice)} />
        ) : (
          <div className="srv-wait">
            <Desktop size={32} aria-hidden />
            <h1>Mindspark isn&apos;t ready here yet</h1>
            <p>The person who looks after the school&apos;s server needs to finish setting it up. They do that on the server computer itself, where Mindspark opens on this page.</p>
            <Link className="btn btn--secondary" href="/">
              Try again
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

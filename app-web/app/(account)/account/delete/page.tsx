import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { DeleteAdultAccount } from "@/features/account/components/delete-account";
import { plural } from "@/lib/domain/classes/labels";
import { requireAdult } from "@/lib/server/adults/access";
import { childrenOf } from "@/lib/server/adults/guardians";
import { classRepo } from "@/lib/server/classes/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { departuresOf } from "@/lib/server/schools/staff";

export const metadata = { title: "Delete my account — Mindspark" };

export default async function DeleteAccountPage() {
  const { adult } = await requireAdult();
  const schools = schoolsAvailable();
  const [departures, children, rooms] = await Promise.all([schools ? departuresOf(adult.id) : [], schools ? childrenOf(adult.id) : [], classRepo().classesOf(adult.id)]);
  const own = rooms.filter((r) => !r.schoolId);
  const tests = await classRepo().testsOf(own.map((r) => r.id));
  const named = (outcome: string) => departures.filter((d) => d.outcome === outcome).map((d) => d.school);
  const [blocked, closes, leaves] = [named("blocked"), named("closes"), named("leaves")];

  return (
    <section className="page tch tch--narrow">
      <Link href="/account" className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Your account
      </Link>
      <header className="tch-head">
        <div>
          <h1>Delete my account</h1>
          <p>{blocked.length > 0 ? "There is one thing to do first." : "This can't be undone."}</p>
        </div>
      </header>

      {blocked.length > 0 ? (
        <div className="tch-empty">
          <h2>Hand over {blocked.map((s) => s.name).join(" and ")}</h2>
          <p>You&apos;re the only administrator. Without one, nobody could let teachers in or help students who can&apos;t log in. Make someone else an administrator, then come back.</p>
          <div className="tch-form__actions">
            {blocked.map((s) => (
              <Link key={s.id} className="btn btn--primary" href={`/school/${s.id}/staff`}>
                {blocked.length > 1 ? `Staff at ${s.name}` : "See the staff"}
              </Link>
            ))}
            <Link className="btn btn--secondary" href="/account">
              Keep my account
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="acc-fate">
            <section aria-labelledby="goes">
              <h2 id="goes">What goes</h2>
              <ul>
                <li>Your name, how you log in, and your password.</li>
                {own.length > 0 && (
                  <li>
                    {plural(own.length, "class", "classes")} of your own, with {plural(tests.length, "test")} and every result. Print any you want to keep.
                  </li>
                )}
                {leaves.map((s) => (
                  <li key={s.id}>Your place on the staff of {s.name}.</li>
                ))}
                {closes.map((s) => (
                  <li key={s.id}>{s.name}: nobody else works there on Mindspark, so it closes.</li>
                ))}
                {children.length > 0 && <li>Your link to {plural(children.length, "child", "children")}.</li>}
              </ul>
            </section>
            <section aria-labelledby="stays">
              <h2 id="stays">What stays</h2>
              <ul>
                {leaves.map((s) => (
                  <li key={s.id}>{s.name} keeps its classes, tests and results, and your name in its record of who did what. The classes you taught wait for another teacher.</li>
                ))}
                <li>What students learnt stays in their own accounts.</li>
                {children.length > 0 && <li>Your children keep their accounts and everything in them.</li>}
              </ul>
            </section>
          </div>
          <DeleteAdultAccount />
        </>
      )}
    </section>
  );
}

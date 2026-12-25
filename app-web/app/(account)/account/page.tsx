import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { NameForm, PasswordForm } from "@/features/account/components/account-forms";
import { logOut } from "@/features/auth/server/actions";
import { requireAdult } from "@/lib/server/adults/access";
import { childrenOf } from "@/lib/server/adults/guardians";
import { accountForProfile } from "@/lib/server/auth";
import { classRepo } from "@/lib/server/classes/store";
import { schoolsAvailable, schoolsCanSignUp } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";

export const metadata = { title: "Your account — Mindspark" };

export default async function AccountPage() {
  const { adult, account } = await requireAdult();
  const schools = schoolsAvailable();
  const [places, links, rooms] = await Promise.all([schools ? workplacesOf(adult.id) : [], schools ? childrenOf(adult.id) : [], classRepo().classesOf(adult.id)]);
  const working = places.filter(({ school }) => school.status === "waiting" || school.status === "approved");
  const children = (await Promise.all(links.map(async ({ childId }) => ({ id: childId, name: (await accountForProfile(childId))?.name })))).filter((c) => c.name);
  const ownRooms = rooms.some((r) => !r.schoolId);
  return (
    <section className="page tch tch--narrow">
      <header className="tch-head">
        <div>
          <h1>Your account</h1>
          <p>One account for everything you do in Mindspark.</p>
        </div>
      </header>

      <div className="tch-settings acc">
        <section className="acc-row" aria-labelledby="acc-you">
          <h2 id="acc-you">You</h2>
          <NameForm name={adult.name} school={ownRooms || adult.school ? (adult.school ?? "") : undefined} />
        </section>
        <section className="acc-row" aria-labelledby="acc-login">
          <h2 id="acc-login">Logging in</h2>
          <div className="acc-login">
            <p>
              You log in with the {account.kind} <b>{account.signInName}</b>. Students never see it.
            </p>
            <PasswordForm signInName={account.signInName} />
          </div>
        </section>
        {schools && (
          <>
            <section className="acc-row" aria-labelledby="acc-schools">
              <h2 id="acc-schools">Schools</h2>
              <div>
                {working.length === 0 ? (
                  <p>You don&apos;t work at a school on Mindspark.</p>
                ) : (
                  <ul className="acc-places">
                    {working.map(({ school, staff }) => (
                      <li key={school.id}>
                        <Link href={staff.admin ? `/school/${school.id}` : "/teach"}>
                          <b>{school.name}</b>
                          <span>{school.status === "waiting" ? "Administrator, waiting for our call" : staff.admin ? "Administrator" : "Teacher"}</span>
                          <CaretRight size={16} aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {schoolsCanSignUp() && (
                  <Link className="acc-more" href="/start/school">
                    Add a school you run
                  </Link>
                )}
              </div>
            </section>
            <section className="acc-row" aria-labelledby="acc-children">
              <h2 id="acc-children">Children</h2>
              <div>
                {children.length === 0 ? (
                  <p>No child is linked to you.</p>
                ) : (
                  <ul className="acc-places">
                    {children.map((c) => (
                      <li key={c.id}>
                        <Link href="/family">
                          <b>{c.name}</b>
                          <span>Linked to you</span>
                          <CaretRight size={16} aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <Link className="acc-more" href="/family/add">
                  Add a child
                </Link>
              </div>
            </section>
          </>
        )}
        <section className="acc-row" aria-labelledby="acc-privacy">
          <h2 id="acc-privacy">Privacy</h2>
          <div className="acc-do">
            <p>What Mindspark keeps about you, your students and your children, and who sees it.</p>
            <Link className="btn btn--secondary" href="/privacy">
              Read the notice
            </Link>
          </div>
        </section>
        <section className="acc-row" aria-labelledby="acc-out">
          <h2 id="acc-out">Leaving</h2>
          <div className="acc-out">
            <div className="acc-do">
              <p>Log out on a shared or school computer: students&apos; results are behind this account.</p>
              <form action={logOut}>
                <button type="submit" className="btn btn--secondary">
                  Log out
                </button>
              </form>
            </div>
            <div className="acc-do">
              <p>Delete your account. We show you what goes and what stays first.</p>
              <Link className="btn btn--secondary tch-danger" href="/account/delete">
                Delete my account
              </Link>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}

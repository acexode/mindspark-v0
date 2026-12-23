import Link from "next/link";
import { logOut } from "@/features/auth/server/actions";
import { AccountForm } from "@/features/classes/components/teacher/account-form";
import { currentAccount } from "@/lib/server/auth";
import { requireTeacher } from "@/lib/server/classes/require-teacher";

export const metadata = { title: "Your account — Mindspark" };

export default async function TeacherAccountPage() {
  const teacher = await requireTeacher();
  const account = await currentAccount();
  return (
    <section className="page tch tch--narrow">
      <header className="tch-head">
        <div>
          <h1>Your account</h1>
          <p>
            You log in as <b>{account?.kind === "username" ? `@${account.signInName}` : account?.signInName}</b>. Students never see that.
          </p>
        </div>
      </header>
      <AccountForm name={teacher.name} school={teacher.school ?? ""} />
      <div className="tch-settings tch-section">
        <div className="tch-setting">
          <div>
            <h2>Log out</h2>
            <p>Do this on a shared or school computer: your students&apos; results are behind this account.</p>
          </div>
          <form action={logOut} className="tch-setting__do">
            <button type="submit" className="btn btn--secondary">
              Log out
            </button>
          </form>
        </div>
        <div className="tch-setting">
          <div>
            <h2>Privacy</h2>
            <p>What Mindspark keeps about you and your students, and who sees it.</p>
          </div>
          <div className="tch-setting__do">
            <Link className="btn btn--secondary" href="/privacy">
              Read the notice
            </Link>
          </div>
        </div>
        <div className="tch-setting">
          <div>
            <h2>Delete my account</h2>
            <p>Deletes your classes, tests and all their results. What your students learnt stays in their own accounts.</p>
          </div>
          <div className="tch-setting__do">
            <Link className="btn btn--secondary tch-danger" href="/teach/account/delete">
              Delete my account
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

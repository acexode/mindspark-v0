import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { DeleteTeacherAccount } from "@/features/classes/components/teacher/delete-account";
import { plural } from "@/lib/domain/classes/labels";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { classRepo } from "@/lib/server/classes/store";

export const metadata = { title: "Delete my account — Mindspark" };

export default async function DeleteTeacherPage() {
  const teacher = await requireTeacher();
  const classes = await classRepo().classesOf(teacher.id);
  const tests = await classRepo().testsOf(classes.map((c) => c.id));
  return (
    <section className="page tch tch--narrow">
      <Link href="/teach/account" className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Account
      </Link>
      <header className="tch-head">
        <div>
          <h1>Delete my account</h1>
          <p>
            {classes.length > 0 ? `${plural(classes.length, "class", "classes")} and ${plural(tests.length, "test")} go with it, and every result in them.` : "Your name, school and sign-in go with it."} This can&apos;t be undone. Print any
            results you want to keep first.
          </p>
        </div>
      </header>
      <DeleteTeacherAccount />
    </section>
  );
}

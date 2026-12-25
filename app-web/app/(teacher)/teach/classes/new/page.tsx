import { schoolClassesOf } from "@/lib/domain/student/curriculum";
import { redirect } from "next/navigation";
import { NewClassForm } from "@/features/classes/components/teacher/new-class-form";
import { SECONDARY_CLASS_LEVELS, UNDERGRADUATE_CLASS_LEVELS } from "@/lib/domain/student/types";
import { subjectChoices } from "@/lib/server/classes/bank";
import { requireTeaching } from "@/lib/server/classes/require-teacher";

export const metadata = { title: "New class — Mindspark" };

export default async function NewClassPage() {
  // Someone whose school gives them their classes makes none here.
  if (!(await requireTeaching()).ownClasses) redirect("/teach");
  const secondary = [...SECONDARY_CLASS_LEVELS] as string[];
  const university = [...UNDERGRADUATE_CLASS_LEVELS] as string[];
  const subjects = Object.fromEntries([
    ...secondary.map((level) => [level, subjectChoices("secondary", level)] as const),
    ...university.map((level) => [level, subjectChoices("undergraduate", level)] as const),
  ]);
  return (
    <section className="page tch tch--narrow">
      <header className="tch-head">
        <div>
          <h1>New class</h1>
          <p>You get a join code as soon as you make it. You can have a class for each group you teach.</p>
        </div>
      </header>
      <NewClassForm
        groups={[
          { name: "Junior", levels: secondary.filter((l) => l.startsWith("JSS")) },
          { name: "Senior", levels: secondary.filter((l) => l.startsWith("SS")) },
          { name: "Cambridge IGCSE", levels: schoolClassesOf("igcse") },
          { name: "University", levels: university },
        ]}
        subjects={subjects}
      />
    </section>
  );
}

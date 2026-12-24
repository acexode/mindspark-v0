import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { ClassMaker } from "@/features/schools/components/class-maker";
import { getCountry } from "@/lib/content/countries";
import { requireSchool } from "@/lib/server/schools/access";

export const metadata = { title: "Add classes — Mindspark" };

export default async function AddClassesPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const { school, repo } = await requireSchool((await params).schoolId, "admin");
  const existing = (await repo.classes()).map(({ level, arm }) => ({ level, arm }));
  return (
    <section className="page tch tch--narrow sch">
      <Link href={`/school/${school.id}/classes`} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Classes
      </Link>
      <header className="tch-head">
        <div>
          <h1>Add classes</h1>
          <p>Each new class starts with the subjects its level takes.</p>
        </div>
      </header>
      <div className="sch-panel">
        <ClassMaker schoolId={school.id} levels={getCountry(school.country).classes.map(({ id, name }) => ({ id, name }))} existing={existing} />
      </div>
    </section>
  );
}

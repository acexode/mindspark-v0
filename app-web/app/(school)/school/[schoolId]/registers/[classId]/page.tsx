import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { RegisterView } from "@/features/school-days/components/register-view";
import { registerOf } from "@/lib/server/school-days/access";
import { requireSchool } from "@/lib/server/schools/access";
import { classNameIn } from "@/lib/server/schools/view";

export const metadata = { title: "Register — Mindspark" };

interface Props {
  params: Promise<{ schoolId: string; classId: string }>;
  searchParams: Promise<{ day?: string; show?: string }>;
}

/** One class's register, for an administrator to read or put right. */
export default async function ClassRegisterPage({ params, searchParams }: Props) {
  const { schoolId, classId } = await params;
  const pass = await registerOf(await requireSchool(schoolId, "admin-approved"), classId);
  const at = `/school/${pass.school.id}/registers`;
  return (
    <section className="page tch sch">
      <Link href={at} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Registers
      </Link>
      <header className="tch-head">
        <div>
          <h1>{classNameIn(pass.school, pass.klass)} register</h1>
        </div>
      </header>
      <RegisterView pass={pass} at={`${at}/${pass.klass.id}?`} asked={await searchParams} />
    </section>
  );
}

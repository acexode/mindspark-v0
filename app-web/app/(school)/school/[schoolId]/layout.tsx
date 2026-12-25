import { SchoolShell } from "@/components/layout/school-shell";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";
import { isSchoolServer } from "@/lib/server/hub/access";
import { requireSchool } from "@/lib/server/schools/access";

export const dynamic = "force-dynamic";

/** The frame only. Each page under it asks `requireSchool` again: a layout does not run on every visit. */
export default async function SchoolLayout({ children, params }: { children: React.ReactNode; params: Promise<{ schoolId: string }> }) {
  const { school, staff } = await requireSchool((await params).schoolId, "admin");
  const { account } = await requireAdult();
  return (
    <SchoolShell school={school} staff={staff} areas={await areasOf(account)} server={isSchoolServer()}>
      {children}
    </SchoolShell>
  );
}

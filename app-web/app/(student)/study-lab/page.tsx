import { redirect } from "next/navigation";
import { MaterialForm } from "@/features/study-lab/components/material-form";
import { MaterialList } from "@/features/study-lab/components/material-list";
import { studyLabAccess, textMayLeaveThisLaptop } from "@/lib/server/materials/access";
import { listMaterials } from "@/lib/server/materials/store";

export const metadata = { title: "Study lab — Mindspark" };

export default async function StudyLabPage() {
  const access = await studyLabAccess();
  // Secondary students have no study lab; anyone without a profile is sent to set one up.
  if (!access.ok) redirect(access.status === 401 ? "/signup" : "/home");

  const materials = listMaterials(access.profileId);
  const sendsOnline = await textMayLeaveThisLaptop();

  return (
    <section className="page study-lab">
      <header className="page-header">
        <div>
          <span className="eyebrow">Study lab</span>
          <h1>Study from your own material</h1>
          <p>Paste your lecture notes or upload a document, and Mindspark will explain it, write practice questions from it, or both.</p>
        </div>
      </header>
      <div className="study-lab__grid">
        <MaterialForm sendsOnline={sendsOnline} />
        <MaterialList materials={materials} />
      </div>
    </section>
  );
}

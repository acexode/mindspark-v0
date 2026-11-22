import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { MaterialWorkspace } from "@/features/study-lab/components/material-workspace";
import { toPublicMaterialQuestion } from "@/lib/domain/materials/questions";
import type { MaterialTask } from "@/lib/server/ai/materials";
import { studyLabAccess } from "@/lib/server/materials/access";
import { getMaterial } from "@/lib/server/materials/store";

export const metadata = { title: "Study lab — Mindspark" };

const TASKS: MaterialTask[] = ["explain", "questions", "both"];

export default async function MaterialPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ run?: string }> }) {
  const access = await studyLabAccess();
  if (!access.ok) redirect(access.status === 401 ? "/signup" : "/home");

  const { id } = await params;
  const { run } = await searchParams;
  const material = getMaterial(access.profileId, id);
  if (!material) notFound();

  const autoRun = TASKS.find((task) => task === run);

  return (
    <section className="page study-lab">
      <Link href="/study-lab" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Study lab
      </Link>
      <header className="page-header">
        <div>
          <span className="eyebrow">{material.fileName ?? "Pasted text"}</span>
          <h1>{material.title}</h1>
          <p>{material.totalChars.toLocaleString("en")} characters</p>
        </div>
      </header>
      <MaterialWorkspace
        materialId={material.id}
        explanation={material.explanation ?? ""}
        // The browser gets the questions without their answer keys or explanations.
        questions={material.questions.map(toPublicMaterialQuestion)}
        attempts={material.attempts}
        readLimit={{ truncated: material.truncated, usedChars: material.usedChars, totalChars: material.totalChars }}
        autoRun={autoRun}
      />
    </section>
  );
}

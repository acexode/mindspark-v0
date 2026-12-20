import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { MaterialWorkspace } from "@/features/study-lab/components/material-workspace";
import { toPublicMaterialQuestion } from "@/lib/domain/materials/questions";
import { DEPTH_LABEL, DIFFICULTY_LABEL } from "@/lib/domain/materials/topic";
import type { MaterialTask } from "@/lib/server/ai/materials";
import { studyLabAccess } from "@/lib/server/materials/access";
import { getMaterial } from "@/lib/server/materials/store";

export const metadata = { title: "Study lab — Mindspark" };

const TASKS: MaterialTask[] = ["explain", "questions", "both", "topic"];

export default async function MaterialPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ run?: string }> }) {
  const access = await studyLabAccess();
  if (!access.ok) redirect(access.status === 401 ? "/signup" : "/home");

  const { id } = await params;
  const { run } = await searchParams;
  const material = await getMaterial(access.profileId, id);
  if (!material) notFound();

  const isTopic = material.source === "topic";
  const autoRun = TASKS.find((task) => task === run);
  const Icon = isTopic ? Sparkle : FileText;

  return (
    <section className="page study-lab">
      <Link href="/study-lab" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Study lab
      </Link>
      <header className="material-hero">
        <span className="material-hero__icon" aria-hidden>
          <Icon size={28} weight="duotone" />
        </span>
        <div>
          <span className="eyebrow">{isTopic ? "Study guide" : (material.fileName ?? "Pasted text")}</span>
          <h1>{material.title}</h1>
          <p className="material-hero__meta">
            {isTopic && material.topic ? (
              <>
                <span className="badge">{DEPTH_LABEL[material.topic.depth].title}</span>
                <span className="badge">{material.topic.questionCount} questions</span>
                <span className="badge">{DIFFICULTY_LABEL[material.topic.difficulty]}</span>
                {material.topic.audience && <span className="badge badge--brand">{material.topic.audience}</span>}
              </>
            ) : (
              <span className="badge">{material.totalChars.toLocaleString("en")} characters</span>
            )}
          </p>
        </div>
      </header>
      <MaterialWorkspace
        materialId={material.id}
        isTopic={isTopic}
        guide={isTopic ? material.text : ""}
        explanation={material.explanation ?? ""}
        // The browser gets the questions without their answer keys or explanations.
        questions={material.questions.map(toPublicMaterialQuestion)}
        attempts={material.attempts}
        chat={material.chat ?? []}
        readLimit={{ truncated: material.truncated, usedChars: material.usedChars, totalChars: material.totalChars }}
        autoRun={autoRun}
      />
    </section>
  );
}

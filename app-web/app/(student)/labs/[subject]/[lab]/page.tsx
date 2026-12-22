import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import { toPublicLab } from "@/lib/content/lab-schema";
import { resolveLab } from "@/lib/content/labs";
import { getQuestions, getSubject, getSubtopic, idSlug } from "@/lib/content/loader";
import { bestByLab, labStateOf } from "@/lib/domain/labs/state";
import { aiMarkingAvailable } from "@/lib/server/ai/theory-marking";
import { resumeState } from "@/lib/server/labs/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { LabBrief } from "@/features/labs/components/lab-brief";
import { LabRunner } from "@/features/labs/components/lab-runner";

type Params = Promise<{ subject: string; lab: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { subject, lab } = await params;
  return { title: resolveLab(subject, lab)?.title ?? "Virtual lab" };
}

/** One virtual practical: the brief, then the assessed flow on a bench set up for this attempt. */
export default async function LabPage({ params }: { params: Params }) {
  const slugs = await params;
  const lab = resolveLab(slugs.subject, slugs.lab);
  if (!lab) notFound();
  const subject = getSubject(lab.subjectId);
  if (!subject) notFound();

  const profile = await readProfileOrDefault();
  const labs = labStateOf(profile);
  const best = bestByLab(labs).get(lab.id) ?? null;
  const resume = resumeState(lab, labs.active[lab.id]);
  const linked = lab.subtopicIds.map((id) => getSubtopic(id)).filter((s) => s !== null);
  const practice = linked.find((s) => getQuestions(s.subtopic.id).length > 0);
  const practiceHref = practice ? `/practice/${idSlug(subject.id)}/${idSlug(practice.topic.id)}?subtopic=${idSlug(practice.subtopic.id)}` : null;
  const backHref = `/library/${idSlug(subject.id)}#labs`;

  return (
    <div className="page lab-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <header className="lab-head">
        <div className="lab-head__text">
          <p className="lab-head__eyebrow">
            <span>{subject.name} practical</span>
            <span aria-hidden>·</span>
            <span>{lab.examinedBy.join(" and ")} style</span>
            <span aria-hidden>·</span>
            <span>About {lab.minutes} minutes</span>
          </p>
          <h1>{lab.title}</h1>
          <p className="lab-head__aim">
            <strong>Aim.</strong> <MathText text={lab.objective} />
          </p>
          {best && (
            <p className="lab-head__best">
              Your best so far: <strong className="num">{best.percent}%</strong>
            </p>
          )}
        </div>
        <Link className="btn btn--ghost" href={backHref as Route}>
          <ArrowLeft size={18} aria-hidden /> {subject.name}
        </Link>
      </header>

      <LabRunner
        lab={toPublicLab(lab)}
        resume={resume}
        brief={<LabBrief lab={{ apparatus: lab.apparatus, method: lab.method }} />}
        aiAvailable={await aiMarkingAvailable()}
        subtopicNames={linked.map((s) => s.subtopic.name)}
        practiceHref={practiceHref}
        backHref={backHref}
        backLabel={`Back to ${subject.name}`}
      />
    </div>
  );
}

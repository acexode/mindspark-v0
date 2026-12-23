import { notFound, redirect } from "next/navigation";
import type { Route } from "next";
import { resolveSubjectSlug } from "@/lib/content/loader";
import { asksPassage, expectedQuestions } from "@/lib/domain/placement/check";
import { readPlacement, sittingFor } from "@/lib/domain/placement/state";
import { PlacementIntro } from "@/features/placement/components/placement-intro";
import { PlacementQuestions } from "@/features/placement/components/placement-questions";
import { placeableSubject, questionView, tracksFor } from "@/lib/server/placement/service";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Find your place — Mindspark" };
export const dynamic = "force-dynamic";

export default async function PlacementPage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ again?: string }> }) {
  const [{ subject: slug }, { again }] = await Promise.all([params, searchParams]);
  const profile = await readProfileOrDefault();
  const found = resolveSubjectSlug(slug, profile.educationLevel);
  if (!found) notFound();
  const subject = placeableSubject(profile, found.id);
  // Another class, or a subject with too little earlier work: the subject page is the right place to be.
  if (!subject) redirect(`/library/${slug}` as Route);

  const entry = readPlacement(profile.placement)[subject.id];
  const sitting = sittingFor(entry, profile.classLevel);
  const view = sitting && questionView(subject, sitting);
  if (!view && entry?.result?.classLevel === profile.classLevel && !again) redirect(`/placement/${slug}/result` as Route);

  const tracks = tracksFor(subject, profile.classLevel);

  return (
    <div style={{ ["--accent" as string]: subject.accentColor }}>
      {view ? (
        <PlacementQuestions subjectId={subject.id} subjectName={subject.name} slug={slug} first={view} />
      ) : (
        <PlacementIntro subject={subject} about={expectedQuestions(tracks)} passage={asksPassage(tracks)} again={Boolean(entry?.result)} />
      )}
    </div>
  );
}

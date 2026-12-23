import { notFound, redirect } from "next/navigation";
import type { Route } from "next";
import { getSubject, resolveSubjectSlug } from "@/lib/content/loader";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { localDate } from "@/lib/domain/student/activity";
import { PlacementResult } from "@/features/placement/components/placement-result";
import { placeableSubject, placementOffers, resultView } from "@/lib/server/placement/service";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Where you start — Mindspark" };
export const dynamic = "force-dynamic";

export default async function PlacementResultPage({ params }: { params: Promise<{ subject: string }> }) {
  const { subject: slug } = await params;
  const profile = await readProfileOrDefault();
  const found = resolveSubjectSlug(slug, profile.educationLevel);
  if (!found) notFound();
  const subject = placeableSubject(profile, found.id);
  const result = subject && resultView(profile, subject, localDate());
  if (!result) redirect(`/library/${slug}` as Route);

  const others = profile.selectedSubjectIds.flatMap((id) => (id === subject.id ? [] : (getSubject(id) ?? [])));
  const [other = null] = placementOffers(profile, others.map((s) => buildSubjectOverview(s, profile)));
  return (
    <div style={{ ["--accent" as string]: subject.accentColor }}>
      <PlacementResult subject={subject} slug={slug} result={result} other={other} />
    </div>
  );
}

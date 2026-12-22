import type { Route } from "next";
import { redirect } from "next/navigation";

/** The topic list lives on the map now; older links land there with the subject chosen. */
export default async function ArenaSubjectPage({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  redirect(`/arena/blackout?subject=${encodeURIComponent(subject)}` as Route);
}

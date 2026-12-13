import { redirect } from "next/navigation";
import { PracticeRunner } from "@/features/utme/components/practice-runner";
import { utmeAccess } from "@/lib/server/utme/access";
import { subjectMeta } from "@/lib/server/utme/service";

export const metadata = { title: "Today’s set — Mindspark" };

export default async function UtmeTodayPage() {
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const state = access.profile.utme;
  if (!state) redirect("/utme/setup");
  if (!state.targets) redirect("/utme");
  return <PracticeRunner subjects={state.subjectIds.map(subjectMeta)} />;
}

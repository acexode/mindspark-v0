import type { Metadata } from "next";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { SkillsLibraryView } from "@/features/skills/components/skills-library";
import { buildSkillsLibrary } from "@/features/skills/server/library";

export const metadata: Metadata = { title: "Skills" };

export default async function SkillsPage() {
  const profile = await readProfileOrDefault();
  return <SkillsLibraryView library={buildSkillsLibrary(profile)} />;
}

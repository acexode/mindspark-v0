import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPreparedSkill, preparedSkillIdsFor } from "@/lib/content/loader";
import { getSkill, lessonSkills } from "@/lib/domain/skills/catalogue";
import { skillLevelFor } from "@/lib/domain/skills/levels";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { SkillEmpty } from "@/features/skills/components/skill-empty";
import { SkillViewHeader } from "@/features/skills/components/skill-view-header";
import { renderPrepared } from "@/features/skills/renderers";
import { resolveLessonScope, skillHref } from "@/features/skills/server/lesson-scope";

type Params = Promise<{ subject: string; topic: string; subtopic: string; skill: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { skill: skillId } = await params;
  return { title: getSkill(skillId)?.name ?? "Study tools" };
}

export default async function LessonSkillPage({ params }: { params: Params }) {
  const { skill: skillId, ...slugs } = await params;
  const profile = await readProfileOrDefault();
  const skill = getSkill(skillId);
  const scope = resolveLessonScope(profile, slugs);
  if (!skill || !skill.inputs.includes("subtopic") || !scope) notFound();

  const { subject, topic, subtopic, lessonHref } = scope;
  // Dialogue skills are conversations: they run in the tutor, on this lesson.
  if (skill.renderer === "dialogue" && skill.status === "available" && !scope.locked) {
    redirect(`/tutor?subtopic=${encodeURIComponent(subtopic.id)}&skill=${skill.id}` as never);
  }
  const level = skillLevelFor(profile);
  const prepared = scope.locked || !scope.lesson ? null : getPreparedSkill(subtopic.id, skill.id);
  const ready = new Set(preparedSkillIdsFor(subtopic.id));
  const tabs = lessonSkills(level).map((s) => ({ id: s.id, name: s.name, icon: s.icon, href: skillHref(lessonHref, s.id), ready: ready.has(s.id) || s.renderer === "dialogue" }));
  const output = prepared ? renderPrepared(skill, prepared, `${subject.name} · ${topic.name}`) : null;

  return (
    <div className="page sk-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <SkillViewHeader
        eyebrow={[skill.name, subject.name, topic.name]}
        title={subtopic.name}
        lead={leadFor(skill.id, prepared)}
        lessonHref={lessonHref}
        currentSkillId={skill.id}
        tabs={tabs}
        printable={Boolean(output)}
      />

      {output ?? (
        <SkillEmpty
          icon={skill.icon}
          title={emptyTitle(skill.status, skill.name, scope.locked, subtopic.name)}
          body={emptyBody(skill.status, scope.locked)}
          primary={{ label: scope.locked ? "Open the lesson" : "Read the lesson", href: lessonHref }}
          secondary={{ label: "See all skills", href: "/skills" }}
        />
      )}

      {output && prepared && (
        <p className="sk-provenance no-print">
          Written from the Mindspark lesson on {subtopic.name}, and nothing else.
          {prepared.provenance.verified ? " Checked by a teacher." : " Not yet checked by a teacher."}
        </p>
      )}
    </div>
  );
}

function leadFor(skillId: string, prepared: ReturnType<typeof getPreparedSkill>): string {
  if (skillId === "sticky-notes" && prepared?.kind === "cards") {
    return `${prepared.output.cards.length} sticky notes, one idea each. Read them, cover them, then see how many you can say back.`;
  }
  if (skillId === "handwritten") return "The lesson written up the way a top student would: key terms highlighted, formulas boxed, reminders in the margin.";
  return "A study tool for this lesson.";
}

function emptyTitle(status: string, name: string, locked: boolean, subtopicName: string): string {
  if (locked) return "Open this lesson first";
  if (status === "planned") return `${name} is coming soon`;
  return `${name} for ${subtopicName} are on the way`;
}

function emptyBody(status: string, locked: boolean): string {
  if (locked) return "This topic is not open for you yet. The lesson page explains what to finish first.";
  if (status === "planned") return "We are building this study tool now. Until it arrives, the lesson covers everything.";
  return "Each set is written from the lesson and checked before it goes up, so they arrive a few lessons at a time. The lesson covers everything in the meantime.";
}

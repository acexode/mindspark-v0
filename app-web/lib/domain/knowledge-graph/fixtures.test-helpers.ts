import type { ClassLevel, Subject, Subtopic } from "@/lib/content/schema";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";

/** Small subject trees for the knowledge-graph tests. */

export function sub(id: string, order: number, prerequisites: string[] = [], classLevels?: ClassLevel[]): Subtopic {
  return {
    id,
    name: titleOf(id),
    order,
    summary: "A test subtopic.",
    prerequisites,
    objectives: [{ id: `${id}.o1`, text: "A test objective." }],
    ...(classLevels ? { classLevels } : {}),
  };
}

export function subject(
  id: string,
  topics: { slug: string; subtopics: Subtopic[]; classLevels?: ClassLevel[] }[],
  level: Subject["level"] = "secondary",
): Subject {
  return {
    id,
    level,
    name: titleOf(id),
    shortName: id,
    description: "A subject used only in these tests.",
    curricula: ["WAEC"],
    classLevels: ["SS1", "SS2", "SS3"],
    accentColor: "#123456",
    icon: "book",
    provenance: { sources: [{ id: "t", title: "Test", type: "authored" }], reviewStatus: "draft", verified: false },
    topics: topics.map((t, i) => ({
      id: `${id}.${t.slug}`,
      name: titleOf(t.slug),
      order: i + 1,
      summary: "A test topic.",
      classLevels: t.classLevels ?? (level === "secondary" ? ["SS1"] : ["Year1"]),
      subtopics: t.subtopics,
    })),
  };
}

export function mastery(entries: Record<string, [score: number, evidence: number]>): MasteryMap {
  return Object.fromEntries(
    Object.entries(entries).map(([id, [score, evidenceCount]]) => [
      id,
      { subtopicId: id, score, evidenceCount, state: "developing" as const, lastPractisedAt: "2026-12-01T10:00:00.000Z" },
    ]),
  );
}

function titleOf(id: string): string {
  const last = id.split(".").pop() ?? id;
  return last.charAt(0).toUpperCase() + last.slice(1).replace(/-/g, " ");
}

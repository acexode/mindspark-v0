import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getContentIndex } from "./loader";
import { findCycles } from "./prerequisite-validate";
import type { Subject } from "./schema";
import { buildGraph } from "@/lib/domain/knowledge-graph/graph";
import { OUTER_LANE_CAP } from "@/lib/domain/knowledge-graph/map-view";

/**
 * The order the university courses on disk list. A student is sent back along these links, so a link may only point to
 * something they have already met: an earlier semester of the same programme, or the same semester no later in the
 * course order.
 */

const ROOT = path.join(process.cwd(), "content", "subjects");
const slugs = fs.readdirSync(ROOT).filter((d) => /^(cs-|cve-|undergrad-cs$)/.test(d));
const index = getContentIndex();
const courses = slugs.map((slug) => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, slug, "subject.json"), "utf8")) as { id: string };
  return { slug, subject: index.subjects.find((s) => s.id === raw.id)! };
});

/** Year then semester, as one number that grows through the programme. */
function term(subject: Subject): number {
  const year = Math.min(...subject.topics.flatMap((t) => t.classLevels).map((l) => Number(l.replace(/\D/g, ""))));
  return year * 10 + Number(String(subject.semester ?? "0").replace(/\D/g, "") || 0);
}

describe.each(courses)("prerequisites of $slug", ({ slug, subject }) => {
  const entries = subject.topics.flatMap((topic) => topic.subtopics.map((subtopic) => ({ topic, subtopic })));

  it("lists its own order, few and direct", () => {
    expect(entries.filter((e) => e.subtopic.prerequisites.length > 0).length).toBeGreaterThanOrEqual(entries.length / 2);
    for (const { subtopic } of entries) expect(subtopic.prerequisites.length, subtopic.id).toBeLessThanOrEqual(3);
    const outside = new Set(entries.flatMap((e) => e.subtopic.prerequisites).filter((id) => index.subtopicById.get(id)!.subject.id !== subject.id));
    expect(outside.size).toBeLessThanOrEqual(OUTER_LANE_CAP);
  });

  it("only goes back to work the student has met, in every programme that has the course", () => {
    for (const { topic, subtopic } of entries) {
      for (const id of subtopic.prerequisites) {
        const from = index.subtopicById.get(id)!;
        const where = `${subtopic.id} needs ${id}`;
        if (from.subject.id === subject.id) {
          expect(from.topic.order * 100 + from.subtopic.order, where).toBeLessThan(topic.order * 100 + subtopic.order);
          continue;
        }
        expect(from.subject.programmes, where).toEqual(expect.arrayContaining(subject.programmes ?? []));
        expect(term(from.subject), where).toBeLessThanOrEqual(term(subject));
        if (term(from.subject) === term(subject)) expect(from.topic.order, where).toBeLessThanOrEqual(topic.order);
      }
    }
  });

  // The first Computer Science course had links before there were sidecars; only its later ones have a reason.
  it.skipIf(slug === "undergrad-cs")("gives a reason for every link", () => {
    const review = JSON.parse(fs.readFileSync(path.join(ROOT, slug, "prerequisites.review.json"), "utf8")) as unknown;
    const text = JSON.stringify(review);
    for (const { subtopic } of entries) for (const id of subtopic.prerequisites) expect(text, `${subtopic.id} <- ${id}`).toContain(id);
  });
});

it("university courses on disk are ordered by their own links, without a cycle", () => {
  const graph = buildGraph(courses.map((c) => c.subject), "undergraduate");
  expect(graph.courseOrderSubjects.size).toBe(0);
  expect(findCycles(index)).toEqual([]);
});

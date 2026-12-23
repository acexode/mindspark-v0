import { beforeAll, describe, expect, it } from "vitest";
import { getContentIndex, getRevisionCard, getSubject } from "@/lib/content/loader";
import { filterTopicsForClass } from "@/lib/content/class-visibility";
import { citedSubtopicIds } from "@/lib/content/revision-schema";
import { cardForSubtopics } from "./for-class";

// Reading all the content the first time can take longer than one test is allowed.
beforeAll(() => void getContentIndex(), 60_000);

const cardFor = (studentClass: string) => {
  const topic = getSubject("sec.mathematics")!.topics.find((t) => t.id === "sec.mathematics.jss-shapes-and-graphs")!;
  const visible = filterTopicsForClass([topic], studentClass)[0]!.subtopics;
  return { visible, card: cardForSubtopics(getRevisionCard(topic.id)!, visible)! };
};

describe("cardForSubtopics", () => {
  it("gives a JSS1 student only lines from lessons they can open", () => {
    const { visible, card } = cardFor("JSS1");
    const open = new Set(visible.map((s) => s.id));
    expect(citedSubtopicIds(card).every((id) => open.has(id))).toBe(true);
    expect(JSON.stringify(card)).not.toMatch(/bearing/i);
  });

  it("leaves a card alone when the student can open everything on it", () => {
    expect(cardFor("JSS3").card).toBe(getRevisionCard("sec.mathematics.jss-shapes-and-graphs"));
  });

  it("is null when no line fits, and never empty for a class that sees the topic", () => {
    expect(cardForSubtopics(getRevisionCard("sec.mathematics.jss-shapes-and-graphs")!, [])).toBeNull();
    const empty: string[] = [];
    for (const [topicId, card] of getContentIndex().revisionByTopicId) {
      const topic = getSubject(topicId.split(".").slice(0, 2).join("."))?.topics.find((t) => t.id === topicId);
      for (const c of ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"]) {
        const seen = topic && filterTopicsForClass([topic], c)[0];
        if (seen && !cardForSubtopics(card, seen.subtopics)) empty.push(`${c} ${topicId}`);
      }
    }
    expect(empty).toEqual([]);
  });
});

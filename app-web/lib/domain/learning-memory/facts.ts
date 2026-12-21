import { factKey } from "./keys";
import { midSentence } from "./session";
import type { HelpStrategy, LearningMemory } from "./types";

/** One remembered fact as the memory page shows it: plain words, the reason, and the key that removes it. */
export interface FactView {
  key: string;
  /** The fact itself, one sentence. */
  text: string;
  /** Why Mindspark thinks so, or where it came from. */
  basis: string;
  /** Points listed under the fact (key points still to explain). */
  items?: string[];
  /** yyyy-mm-dd the fact is from, when it has one. */
  on?: string;
  href?: { subtopicId: string };
}

export interface FactGroup {
  id: "last" | "hard" | "explain" | "helped";
  title: string;
  /** One line under the title saying how these facts are worked out. */
  how: string;
  facts: FactView[];
}

const HELPED_WORDS: Record<HelpStrategy, string> = {
  "worked-example": "Going through a worked example",
  analogy: "An analogy",
  diagram: "A diagram",
  hint: "A hint, rather than the answer",
  alternate: "Hearing it explained another way",
};

/** The derived facts in groups, in the order a student would want to read them. Empty groups are left out. */
export function factGroups(memory: LearningMemory): FactGroup[] {
  const groups: FactGroup[] = [];
  const last = memory.lastSession;
  if (last) {
    groups.push({
      id: "last",
      title: "Last time",
      how: "Your most recent day of study.",
      facts: [
        {
          key: factKey.lastSession(last.subtopicId, last.on),
          text: `You worked on ${last.name}.`,
          basis: last.tricky ? `${last.note} What tripped you up: ${last.tricky}.` : last.note,
          on: last.on,
          href: { subtopicId: last.subtopicId },
        },
      ],
    });
  }

  const hard: FactView[] = [
    ...memory.struggles.map((s) => ({
      key: factKey.struggle(s.subtopicId),
      text: `${s.name} is giving you trouble.`,
      basis: `From your answers: ${s.reason}.`,
      on: s.since,
      href: { subtopicId: s.subtopicId },
    })),
    ...memory.misconceptions.map((m) => ({
      key: factKey.misconception(m.id),
      text: `A pattern in your mistakes: ${midSentence(m.name)}.`,
      basis: "The same wrong step showed up in more than one question.",
      on: m.on,
    })),
  ];
  if (hard.length > 0) groups.push({ id: "hard", title: "What you're finding hard", how: "Worked out from the last 30 days of answers. It clears itself as you get them right.", facts: hard });

  if (memory.stillToExplain.length > 0) {
    groups.push({
      id: "explain",
      title: "Still to explain",
      how: "Key points you left out the last time you used Teach Me Back.",
      facts: memory.stillToExplain.map((s) => ({
        key: factKey.explain(s.subtopicId),
        text: `In ${s.name}, you left out:`,
        items: s.points.map((p) => p.replace(/[.\s]+$/, "")),
        basis: `You covered ${s.coverage}% of the key points.`,
        on: s.on,
        href: { subtopicId: s.subtopicId },
      })),
    });
  }

  if (memory.whatHelped.length > 0) {
    groups.push({
      id: "helped",
      title: "What has helped",
      how: "Help from the tutor that was followed by a right answer soon after.",
      facts: memory.whatHelped.map((h) => ({
        key: factKey.helped(h.subtopicId, h.strategy),
        text: `${HELPED_WORDS[h.strategy]} helped with ${h.name}.`,
        basis: "You got the next question right.",
        on: h.on,
        href: { subtopicId: h.subtopicId },
      })),
    });
  }
  return groups;
}

/** How many facts are remembered in all: goals, preferences and derived facts. */
export function factCount(memory: LearningMemory): number {
  const prefs = Number(Boolean(memory.preferences.explanationStyle)) + Number(Boolean(memory.preferences.pace));
  return memory.goals.length + prefs + factGroups(memory).reduce((n, g) => n + g.facts.length, 0);
}

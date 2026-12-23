import { LOW_PERCENT, RETEACH_PERCENT, type TestAnalysis, type TopicResult } from "./analysis";

/** A class across its tests: how the average is moving, who has been struggling for a while, which topics stay weak. */
export interface OverviewTest {
  id: string;
  title: string;
  closesAt: string;
  analysis: TestAnalysis;
}

export interface OverviewMember {
  id: string;
  name: string;
  joinedAt: string;
}

/** A percent, "absent", or "before" when the student had not joined yet. */
export type Cell = number | "absent" | "before";

export interface OverviewRow {
  memberId: string;
  name: string;
  cells: Cell[];
  average: number | null;
  /** Why this student is worth a word, or null. */
  note: string | null;
}

export interface ClassOverview {
  tests: Array<{ id: string; title: string; closesAt: string; average: number; taken: number }>;
  rows: OverviewRow[];
  weakTopics: TopicResult[];
}

const DROP = 20;

/** Tests are given oldest first. A note looks only at the newest few, so a poor start is not held against anyone. */
function noteFor(cells: Cell[]): string | null {
  const theirs = cells.filter((c) => c !== "before");
  const lastTwo = theirs.slice(-2);
  if (lastTwo.length === 2 && lastTwo.every((c) => c === "absent")) return "Missed the last two tests.";
  const marks = theirs.filter((c): c is number => typeof c === "number");
  const recent = marks.slice(-3);
  const low = recent.filter((m) => m < LOW_PERCENT).length;
  if (low >= 2) return `Below ${LOW_PERCENT}% in ${low} of the last ${recent.length} tests taken.`;
  const last = marks.at(-1);
  const before = marks.slice(0, -1);
  if (last !== undefined && before.length >= 2) {
    const usual = Math.round(before.reduce((a, b) => a + b, 0) / before.length);
    if (usual - last >= DROP) return `Usually about ${usual}%, but ${last}% last time.`;
  }
  return null;
}

export function overviewOf(tests: OverviewTest[], members: OverviewMember[]): ClassOverview {
  const inOrder = [...tests].sort((a, b) => a.closesAt.localeCompare(b.closesAt));
  const marks = inOrder.map((t) => new Map(t.analysis.students.map((s) => [s.memberId, s.percent])));
  const rows = members
    .map((m): OverviewRow => {
      const cells = inOrder.map((t, i): Cell => marks[i]!.get(m.id) ?? (m.joinedAt > t.closesAt ? "before" : "absent"));
      const taken = cells.filter((c): c is number => typeof c === "number");
      return { memberId: m.id, name: m.name, cells, average: taken.length ? Math.round(taken.reduce((a, b) => a + b, 0) / taken.length) : null, note: noteFor(cells) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  const topics = new Map<string, TopicResult>();
  for (const t of inOrder.flatMap((test) => test.analysis.topics)) {
    const sum = topics.get(t.subtopicId);
    topics.set(t.subtopicId, sum ? { ...sum, right: sum.right + t.right, answers: sum.answers + t.answers, questions: sum.questions + t.questions } : { ...t });
  }
  return {
    tests: inOrder.map((t) => ({ id: t.id, title: t.title, closesAt: t.closesAt, average: t.analysis.average, taken: t.analysis.students.length })),
    rows,
    weakTopics: [...topics.values()]
      .map((t) => ({ ...t, percent: Math.round((t.right / t.answers) * 100) }))
      .filter((t) => t.percent < RETEACH_PERCENT)
      .sort((a, b) => a.percent - b.percent)
      .slice(0, 6),
  };
}

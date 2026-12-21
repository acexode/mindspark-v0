import type { AnalysisInput, MockEvent } from "@/lib/domain/exam-analytics/types";

/**
 * Hand-built exam trails for the coach tests. Questions are `<subject>.q<n>`; option "a" is always right,
 * "b" and "c" are wrong. `visit` puts a question on screen for some seconds and optionally answers it
 * (each pick in order, the last one being the final answer) just before moving on.
 */
export type Pick = "a" | "b" | "c";

export interface TrailSection {
  subjectId: string;
  count: number;
  weight?: number;
  mastery?: number;
}

export const START = Date.parse("2026-12-01T09:00:00.000Z");
const iso = (s: number) => new Date(START + s * 1000).toISOString();

export function qid(subjectId: string, n: number): string {
  return `${subjectId}.q${n}`;
}

export function trail(sections: TrailSection[], minutes: number) {
  let clock = 5; // the page takes a few seconds to load before the first ping
  const events: MockEvent[] = [];
  const answers: Record<string, string> = {};
  const questions: AnalysisInput["questions"] = {};
  for (const s of sections) for (let n = 1; n <= s.count; n++) questions[qid(s.subjectId, n)] = { subtopicId: `${s.subjectId}.topic`, correctOptionId: "a", mastery: s.mastery };

  const api = {
    events,
    visit(q: string, seconds: number, picks: Pick[] = []) {
      events.push({ t: iso(clock), q, e: "view" });
      for (const opt of picks) {
        events.push({ t: iso(clock + seconds - 1), q, e: answers[q] ? "change" : "answer", opt });
        answers[q] = opt;
      }
      clock += seconds;
      return api;
    },
    /** Visits every question in a range at one pace, all right unless `wrong` says which (by number). */
    run(subjectId: string, from: number, to: number, seconds: number, wrong: number[] = []) {
      for (let n = from; n <= to; n++) api.visit(qid(subjectId, n), seconds, [wrong.includes(n) ? "b" : "a"]);
      return api;
    },
    setMastery(q: string, mastery: number) {
      questions[q] = { ...questions[q], mastery };
      return api;
    },
    get clock() {
      return clock;
    },
    input(opts: { submitAt?: number; noEvents?: boolean } = {}): AnalysisInput {
      const marks: Record<string, boolean> = {};
      for (const q of Object.keys(questions)) marks[q] = answers[q] === "a";
      return {
        startedAt: iso(0),
        deadline: iso(minutes * 60),
        submittedAt: iso(opts.submitAt ?? clock),
        sections: sections.map((s) => ({ subjectId: s.subjectId, name: s.subjectId.toUpperCase(), questionIds: Array.from({ length: s.count }, (_, i) => qid(s.subjectId, i + 1)), weight: s.weight ?? 1 })),
        questions,
        answers: { ...answers },
        marks,
        events: opts.noEvents ? undefined : [...events],
      };
    },
  };
  return api;
}

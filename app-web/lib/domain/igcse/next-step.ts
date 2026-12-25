import type { SectionCoverage } from "./coverage";
import { percentOf } from "./score";
import type { IgcseState } from "./types";

/** The one thing the hub suggests, with the reason in words. */
export type NextStep =
  | { kind: "resume"; paperId: string; sessionId: string }
  | { kind: "finish-marking"; paperId: string; sessionId: string }
  | { kind: "finish-question"; questionId: string }
  | { kind: "practise"; sectionId: string; title: string; reason: string }
  | { kind: "paper"; paperId: string; title: string; reason: string }
  | { kind: "nothing" };

/** Marks tried in a section before a low share says anything. */
const ENOUGH_MARKS = 8;
const WEAK = 70;
/** Sections tried before a whole paper is a fair thing to ask for. */
const READY = 4;

interface Input {
  papers: ReadonlyArray<{ id: string; name: string; calculator: boolean }>;
  sections: readonly SectionCoverage[];
  state: IgcseState;
  running?: { sessionId: string; paperId: string } | null;
}

export function nextStep({ papers, sections, state, running }: Input): NextStep {
  if (running) return { kind: "resume", ...running };
  if (state.open) return { kind: "finish-question", questionId: state.open.questionId };
  const unmarked = state.papers[0];
  if (unmarked && !unmarked.finished) return { kind: "finish-marking", paperId: unmarked.paperId, sessionId: unmarked.id };

  const ready = sections.filter((s) => s.questions > 0);
  if (ready.length === 0) return { kind: "nothing" };
  const tried = ready.filter((s) => s.done > 0);
  if (tried.length === 0) {
    const first = ready[0]!;
    return { kind: "practise", sectionId: first.id, title: `Start with one question on ${lower(first.name)}`, reason: "Work it out on paper, type your answer, then see how the marks are given." };
  }

  const weakest = tried
    .filter((s) => s.outOf >= ENOUGH_MARKS && percentOf(s.got, s.outOf) < WEAK)
    .sort((a, b) => a.got / a.outOf - b.got / b.outOf)[0];
  const taken = (id: string) => state.papers.filter((p) => p.paperId === id).length;
  const paper = [...papers].sort((a, b) => taken(a.id) - taken(b.id))[0];
  if (paper && taken(paper.id) === 0 && tried.length >= Math.min(READY, ready.length)) {
    return { kind: "paper", paperId: paper.id, title: `Try ${paper.name}`, reason: `You have tried ${tried.length === ready.length ? "every part" : `${tried.length} of the ${ready.length} parts`} of the syllabus. A whole paper shows how they come together, ${paper.calculator ? "with a calculator" : "without a calculator"}.` };
  }
  if (weakest) return { kind: "practise", sectionId: weakest.id, title: `Practise ${lower(weakest.name)}`, reason: `You have ${weakest.got} of ${weakest.outOf} marks there so far: more marks to win back than anywhere else.` };
  const untried = ready.find((s) => s.done === 0);
  if (untried) return { kind: "practise", sectionId: untried.id, title: `Try ${lower(untried.name)}`, reason: "You haven't answered a written question on this part of the syllabus yet." };
  if (paper) return { kind: "paper", paperId: paper.id, title: `Sit ${paper.name} again`, reason: "Every part of the syllabus is going well. Keep your speed up with a new paper." };
  return { kind: "nothing" };
}

const lower = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

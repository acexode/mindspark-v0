import type { FixItem, VivaKind, VivaKindId, VivaSection } from "./types";

/**
 * Mindspark's own check of a document's structure, with no model: the sections a panel expects for this kind of
 * document, and the ones that are too thin to defend. Used to fill "three things to fix" when the model's own
 * suggestions are fewer than three or could not be checked against the text.
 */
interface Expected {
  match: RegExp;
  name: string;
  why: string;
}

const EXPECTED: Partial<Record<VivaKindId, Expected[]>> = {
  "project-defence": [
    { match: /abstract/i, name: "an abstract", why: "panels often read it first and open with it" },
    { match: /method|design|procedure/i, name: "a methodology section", why: "it is where most viva questions come from" },
    { match: /result|finding|analysis/i, name: "a results section", why: "the panel needs to see what you found before it can accept your conclusion" },
    { match: /limitation/i, name: "a short note on limitations", why: "examiners ask about limits; saying them first shows you understand your work" },
    { match: /conclusion|recommendation/i, name: "a conclusion", why: "it should say plainly which objectives you met" },
    { match: /reference|bibliograph/i, name: "a references list", why: "every claim from earlier work needs a source" },
  ],
  proposal: [
    { match: /problem/i, name: "a statement of the problem", why: "the panel will ask what gap you are filling" },
    { match: /objective|aims?\b/i, name: "numbered objectives", why: "each one should be something you can check at the end" },
    { match: /method|design/i, name: "a methodology section", why: "the panel must see that the plan can work" },
    { match: /reference|bibliograph/i, name: "a references list", why: "it shows the reading behind the proposal" },
  ],
  siwes: [
    { match: /organi[sz]ation|company|establishment/i, name: "a profile of the organisation", why: "the panel needs to know where you worked and what it does" },
    { match: /work done|activit|experience/i, name: "a section on the work you did", why: "it is the heart of a SIWES report" },
    { match: /conclusion|recommendation/i, name: "conclusions and recommendations", why: "the panel asks what the scheme taught you" },
  ],
  seminar: [
    { match: /introduction/i, name: "an introduction", why: "it tells the audience what to expect" },
    { match: /conclusion/i, name: "a conclusion", why: "it is the idea the audience should leave with" },
    { match: /reference|bibliograph/i, name: "a references list", why: "a seminar is judged on its sources" },
  ],
  "project-presentation": [
    { match: /aim|question|hypothes/i, name: "the question or aim of your project", why: "the judges ask it first" },
    { match: /method|procedure|apparatus|material/i, name: "a clear method", why: "judges check that the test was fair" },
    { match: /result|observation/i, name: "your results", why: "they show what you found" },
    { match: /conclusion/i, name: "a conclusion", why: "it answers your question" },
  ],
};

/** Below this, a section that matters is too thin to defend. */
const THIN_WORDS = 120;
const IMPORTANT = /method|design|result|finding|analysis|work done|procedure/i;

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function documentChecks(kind: VivaKind, sections: readonly VivaSection[]): FixItem[] {
  const out: FixItem[] = [];
  // Numbered parts mean the document had no headings we could read: that is the first thing to fix.
  if (sections.length > 0 && sections.every((s) => /^Part \d+:/.test(s.title))) {
    out.push({ text: "Add clear headings (for example Introduction, Methodology, Results, Conclusion) so a panel can find its way round your document.", by: "check" });
  }
  for (const expected of EXPECTED[kind.id] ?? []) {
    if (!sections.some((s) => expected.match.test(s.title))) out.push({ text: `Add ${expected.name}: ${expected.why}.`, by: "check" });
  }
  for (const section of sections) {
    if (!section.askable || !IMPORTANT.test(section.title)) continue;
    const n = wordCount(section.text);
    if (n < THIN_WORDS) {
      out.push({ text: `“${section.title}” is short (about ${n} words). Say more about what you did and why; panels spend the most time here.`, sectionId: section.id, by: "check" });
    }
  }
  return out;
}

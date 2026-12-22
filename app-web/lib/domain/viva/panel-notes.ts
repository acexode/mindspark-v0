import type { PersonaId, PlannedQuestion, VivaKind, VivaSection } from "./types";

/**
 * Mindspark's own panel notes: likely questions built by code from the source's headings, with no model. They are
 * the printable list offered when no model is available, the opening question of every session, and the top-up
 * when a model's questions are dropped for not quoting the source. Generic panel habits, not curriculum content.
 */

interface Rule {
  match: RegExp;
  questions: string[];
}

const SECTION_RULES: Rule[] = [
  { match: /abstract|summary/i, questions: ["In two minutes: what did you do, how did you do it, and what did you find?"] },
  { match: /problem/i, questions: ["What exactly is the problem, and how do you know it is a real one?"] },
  { match: /aims?\b|objective/i, questions: ["Which of your objectives did you fully meet, and which only in part?"] },
  { match: /research question|hypothes/i, questions: ["How did your results answer your research questions?"] },
  { match: /literature|related work|framework/i, questions: ["Which earlier study is closest to yours, and what do you do differently?"] },
  {
    match: /method|design|procedure|apparatus|materials/i,
    questions: ["Why did you choose this method over the alternatives?", "How did you make sure your measurements or data were reliable?"],
  },
  { match: /sampl|population|data collection|questionnaire/i, questions: ["How did you choose your sample, and how might that affect your results?"] },
  { match: /implement|system|architecture|development/i, questions: ["Walk us through how it works, and why you built it this way."] },
  { match: /test|evaluat/i, questions: ["How did you test it, and what did your tests not cover?"] },
  { match: /result|finding|analysis|observation/i, questions: ["What is your most important result, and what could make it wrong?"] },
  { match: /discussion/i, questions: ["How do your results compare with what others found?"] },
  { match: /limitation|challenge|problems encountered/i, questions: ["Which limitation worries you most, and how would you deal with it next time?"] },
  { match: /conclusion|recommendation/i, questions: ["What would you do differently if you started again?", "Who should act on your recommendations, and what would it cost them?"] },
  { match: /significance|justification|scope/i, questions: ["Who gains from this work, and how?"] },
  { match: /budget|timeline|work plan/i, questions: ["What will you do if the work takes longer or costs more than planned?"] },
  { match: /work done|activities|experience|organisation|company/i, questions: ["What was the hardest task you did there, and how did you handle it?"] },
  { match: /skill|project/i, questions: ["Tell us about one thing you built yourself and a problem you solved along the way."] },
];

/** Questions every panel of this kind tends to ask, whatever the document says. */
const KIND_QUESTIONS: Record<VivaKind["id"], string[]> = {
  "project-defence": ["What is your own contribution, beyond what others had already done?", "If you had six more months, what would you add?"],
  proposal: ["Why is this worth studying now?", "What could stop you from finishing, and what is your plan if it happens?"],
  siwes: ["How did what you learnt in class help you at your placement?", "What did the placement teach you that lectures did not?"],
  seminar: ["What is the one idea you want the audience to remember?", "Which of your sources do you trust most, and why?"],
  "oral-exam": ["Which idea in this module do you find hardest, and how would you explain it?"],
  "technical-interview": ["Tell us about a bug that took you a long time to fix.", "Why do you want this role?"],
  scholarship: ["Why should you get this scholarship ahead of other good candidates?", "What will you do with your education to help others?"],
  admission: ["Why do you want to come to this school?", "Tell us about a subject you find hard and what you do about it."],
  "project-presentation": ["How did you keep your test fair?", "If you did the project again, what would you change?"],
  "oral-english": ["What is the most important point you made, and why?", "Give one more example that supports your view."],
};

/** The question that opens a session, from its chair. Grounded by construction: it points at a section heading. */
export function openingQuestion(kind: VivaKind, sections: readonly VivaSection[], topic?: string): PlannedQuestion {
  const first = sections.find((s) => s.askable) ?? sections[0];
  const chair = kind.panel[0];
  const text: Record<VivaKind["id"], string> = {
    "project-defence": "Welcome. Before we begin, give us a short summary of your project: the problem, what you did and what you found.",
    proposal: "Welcome. Tell us briefly what you plan to study, and why it matters.",
    siwes: "Good to have you. Tell us where you did your industrial training and what your role was there.",
    seminar: "Thank you for your seminar. In a few sentences, what is your paper about?",
    "oral-exam": `Let's begin with the basics. In your own words, what is ${first?.title ?? "this module"} about?`,
    "technical-interview": "Thanks for coming in. Tell us about yourself and the work you're most proud of.",
    scholarship: "You're welcome. Please tell us a little about yourself.",
    admission: "You're welcome. Tell us about yourself and your present school.",
    "project-presentation": "Welcome. Tell us about your project: what question were you trying to answer?",
    "oral-english": `Please speak on this topic: “${topic ?? first?.text ?? ""}”. Type what you would say, as if you were speaking for about two minutes.`,
  };
  return { personaId: chair, question: text[kind.id], cite: { from: "heading", sectionId: first?.id ?? "s1" }, by: "notes" };
}

/** Likely questions for each askable section, then the kind's own, shared round the panel. */
export function likelyQuestions(kind: VivaKind, sections: readonly VivaSection[]): PlannedQuestion[] {
  const out: PlannedQuestion[] = [];
  const seen = new Set<string>();
  const askable = sections.filter((s) => s.askable);
  const panel = kind.panel;
  let turn = 1; // the chair opens; the others take the next questions in turn
  const who = (): PersonaId => panel[turn++ % panel.length];

  for (const section of askable) {
    const rule = SECTION_RULES.find((r) => r.match.test(section.title));
    const questions =
      rule?.questions ??
      (kind.source === "course"
        ? [`Explain ${section.title} as you would to a classmate.`, `Give an example of ${section.title} in practice.`]
        : kind.source === "document"
          ? [`What is the main point of “${section.title}”, and why does it belong in your work?`]
          : []);
    for (const question of questions) {
      if (seen.has(question)) continue;
      seen.add(question);
      out.push({ personaId: who(), question, cite: { from: "heading", sectionId: section.id }, by: "notes" });
    }
  }
  const anchor = askable[0]?.id ?? sections[0]?.id ?? "s1";
  for (const question of KIND_QUESTIONS[kind.id]) out.push({ personaId: who(), question, cite: { from: "heading", sectionId: anchor }, by: "notes" });
  return out;
}

import type { Curriculum } from "@/lib/domain/student/curriculum";
import { persona } from "./personas";
import type { PersonaId, VivaEngine, VivaKind, VivaSection, VivaTurn } from "./types";

/**
 * The panel's prompts, built by code from the session kind, its examiners and the level. The student's document and
 * answers always travel as fenced data (runStructuredTask), never inside these instructions.
 */
export const VIVA_PROMPT_VERSION = "viva-3";

/** How much of the source the panel reads, by engine: the local model reads a few pages at most. */
export const DIGEST_CHARS: Record<VivaEngine, number> = { online: 16_000, local: 4_500 };

function tone(kind: VivaKind): string {
  return kind.level === "secondary"
    ? `The student is ${kind.curriculum === "igcse" ? "a Cambridge IGCSE student and may live in any country" : "a Nigerian secondary school pupil"}. Be warm and encouraging, like a kind teacher. Use short, simple words and one idea per question (25 words at most). Never trick or embarrass them. Calm, plain sentences: no exclamation marks, no emoji.`
    : "The student is a Nigerian university student. Be firm but fair, like a good examiner: polite, curious and specific, pressing for reasons and evidence. One idea per question (35 words at most). No exclamation marks, no emoji.";
}

export function panelLine(id: PersonaId, curriculum?: Curriculum): string {
  const p = persona(id);
  const focus = curriculum === "igcse" ? p.focus.replace(" in Nigeria", "") : p.focus;
  return `- "${id}": ${p.name}, ${p.role}. Focus: ${focus}`;
}

/** The source as the model sees it: each askable section under its id and title, cut to fit the engine's budget. */
export function digest(sections: readonly VivaSection[], engine: VivaEngine): string {
  const askable = sections.filter((s) => s.askable);
  const per = Math.max(400, Math.floor(DIGEST_CHARS[engine] / Math.max(1, askable.length)));
  return askable.map((s) => `[${s.id}] ${s.title}\n${s.text.slice(0, per)}`).join("\n\n");
}

const QUESTION_RULES =
  "Every question must be about one section and must quote a short phrase (5 to 15 words) copied word for word from that section, in `quote`, " +
  "so the student can see what it refers to. Do not ask about anything the source does not contain. No yes/no questions, no questions that " +
  "contain their own answer, and never more than one question at a time. Word the question naturally, as an examiner would say it aloud: " +
  "the quote is shown to the student beside the question, so do not copy it into the question.";

export function planSystem(kind: VivaKind): string {
  return [
    `You are the examiners on a ${kind.occasion} panel. Prepare the main questions the panel will ask.`,
    "The panel:",
    ...kind.panel.map((id) => panelLine(id, kind.curriculum)),
    "Each examiner asks only about their own focus. Share the questions round the panel and cover different sections, the most important ones first.",
    QUESTION_RULES,
    tone(kind),
    'Reply in this shape: {"questions":[{"examiner":"<examiner id>","sectionId":"s3","quote":"words copied from that section","question":"..."}]}.',
  ].join("\n");
}

export function planPrompt(kind: VivaKind, count: number, sourceLabel: string): string {
  return `Write ${count} main questions for this ${kind.occasion}. The student's source is ${sourceLabel.toLowerCase()}, split into sections; each starts with its id in brackets, like [s2].`;
}

export function followUpSystem(kind: VivaKind): string {
  return [
    `You are the examiners on a ${kind.occasion} panel. The student has just answered a question. Decide whether one examiner should press with a follow-up.`,
    "The panel:",
    ...kind.panel.map((id) => panelLine(id, kind.curriculum)),
    'First decide what the answer is, in "answerIs": "complete" (it answers what was asked and gives a reason, with a figure, a fact or a source behind it), "vague", "off the question", "unsupported" or "contradicts the source" (check every figure and which group it belongs to). ' +
      "An answer is complete even when you can think of something more to ask.",
    "Ask a follow-up when the answer is vague, does not answer what was asked, makes a claim without a reason or evidence, or does not match the source. " +
      "Do not ask one when the answer is clear and complete; then set followUp to false.",
    "A follow-up must pick up something the student actually wrote: quote 4 to 12 of their own words, copied exactly, in `quote` with quoteFrom \"answer\" " +
      "(the quote is shown beside the question, so word the question naturally without repeating it). " +
      "If it is about the source instead, quote the source and set quoteFrom \"source\". Never reveal the right answer in the question.",
    tone(kind),
    'Reply in this shape: {"answerIs":"vague","followUp":true,"examiner":"<examiner id>","quoteFrom":"answer","quote":"...","question":"..."} or {"answerIs":"complete","followUp":false}.',
  ].join("\n");
}

export function followUpPrompt(turn: VivaTurn, askedBy: string, passage: string | null, upcoming: readonly string[] = []): string {
  return [
    `${askedBy} asked: "${turn.question}"`,
    passage ? `The question was about this part of the source (inside <source>).` : "",
    "The student's answer is inside <answer>.",
    "A follow-up stays on this question and on the words it quotes; it does not change the subject.",
    upcoming.length > 0 ? `The panel will ask these later, so do not ask them now:\n${upcoming.map((q) => `- ${q}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function reportSystem(kind: VivaKind, aboutDocument: boolean): string {
  return [
    `You are the examiners on a ${kind.occasion} panel, writing feedback for the student after the session.`,
    "For every answered question (numbered Q1, Q2…), check each figure and claim in the answer against the source, then score four things from 1 to 4 (1 needs work, 2 getting there, 3 good, 4 strong): " +
      "clarity (easy to follow, well organised), accuracy (correct and consistent with the source: 1 when the main claim or figure contradicts it, however well it is put), depth (reasons, evidence, examples), " +
      "and challenge (stays calm and reasoned when pressed; for a first question, how well it anticipates doubts). " +
      "Add a one-sentence comment and one concrete way to make that answer stronger (better).",
    "Then list 3 to 5 questions the student should prepare for before the real thing (prepare), each with the section id it is about when it is about one, and why.",
    aboutDocument
      ? "Then give up to 5 specific things to fix in the document itself (fixes), the most important first: each names a section id, quotes 5 to 15 words copied exactly from it, " +
        "and says what to change about those very words (a claim without evidence, a vague method, a missing number, a weak objective). Base each fix on what the section actually says; " +
        "use the student's weak answers as clues to what the document leaves unclear."
      : "Then give 3 specific things to work on in how the student answers (fixes), each in one sentence.",
    "Finally an overall comment of two or three sentences (overall). Write every comment to the student as \"you\", never by name or as \"the student\". " +
      "Be honest and kind; praise what was good. Judge only what the student wrote.",
    tone(kind),
    'Reply in this shape: {"overall":"...","answers":[{"q":1,"clarity":3,"accuracy":2,"depth":2,"challenge":3,"comment":"...","better":"..."}],' +
      '"prepare":[{"question":"...","sectionId":"s2","why":"..."}],"fixes":[{"sectionId":"s4","quote":"...","fix":"..."}]}.',
  ].join("\n");
}

/** The transcript for the report: each question with who asked it and the student's answer. */
export function transcriptText(turns: readonly VivaTurn[]): string {
  return turns
    .map((t, i) => {
      const who = persona(t.personaId);
      const answer = t.passed ? "(The student chose to pass on this question.)" : (t.answer ?? "(no answer)");
      return `Q${i + 1} (${t.kind === "follow-up" ? "follow-up" : "main"}, ${who.role}): ${t.question}\nAnswer: ${answer}`;
    })
    .join("\n\n");
}

import type { Curriculum } from "@/lib/domain/student/curriculum";
import type { EducationLevel } from "@/lib/domain/student/types";
import type { VivaKind, VivaKindId, VivaSession } from "./types";

/**
 * The kinds of session, per level. University sessions run longer with a firmer panel; secondary ones are shorter
 * and gentler. The local model runs a simpler panel: at most one follow-up.
 */
export const VIVA_KINDS: readonly VivaKind[] = [
  {
    id: "project-defence",
    level: "undergraduate",
    title: "Final-year project defence",
    blurb: "Defend your project report in front of your supervisor, an external examiner and an industry assessor.",
    source: "document",
    sourceLabel: "Your project report",
    panel: ["supervisor", "external", "industry"],
    questions: { short: 5, standard: 8 },
    followUps: { online: 4, local: 1 },
    occasion: "final-year project defence",
  },
  {
    id: "proposal",
    level: "undergraduate",
    title: "Research proposal",
    blurb: "Present your proposal and answer questions on the gap, your objectives and whether the plan can work.",
    source: "document",
    sourceLabel: "Your proposal",
    panel: ["supervisor", "external"],
    questions: { short: 4, standard: 7 },
    followUps: { online: 3, local: 1 },
    occasion: "research proposal defence",
  },
  {
    id: "siwes",
    level: "undergraduate",
    title: "SIWES presentation",
    blurb: "Talk through your industrial training: what you did, what you learnt and how it links to your course.",
    source: "document",
    sourceLabel: "Your SIWES report",
    panel: ["siwes-industry", "siwes-school"],
    questions: { short: 4, standard: 7 },
    followUps: { online: 3, local: 1 },
    occasion: "SIWES (industrial training) presentation",
  },
  {
    id: "seminar",
    level: "undergraduate",
    title: "Seminar",
    blurb: "Answer questions from the floor on your seminar paper: its structure, its sources and its claims.",
    source: "document",
    sourceLabel: "Your seminar paper",
    panel: ["coordinator", "external"],
    questions: { short: 4, standard: 6 },
    followUps: { online: 3, local: 1 },
    occasion: "departmental seminar",
  },
  {
    id: "oral-exam",
    level: "undergraduate",
    title: "Oral exam on a course",
    blurb: "Pick a course and a module; two examiners question you on its key ideas, as in a viva voce.",
    source: "course",
    sourceLabel: "A module from your courses",
    panel: ["lecturer", "second-examiner"],
    questions: { short: 4, standard: 7 },
    followUps: { online: 3, local: 1 },
    occasion: "oral examination (viva voce) on a course module",
  },
  {
    id: "technical-interview",
    level: "undergraduate",
    title: "Technical interview",
    blurb: "Bring your CV or a project you built; a lead engineer and a hiring manager take you through it.",
    source: "document",
    sourceLabel: "Your CV or a project write-up",
    panel: ["lead-engineer", "hiring-manager"],
    questions: { short: 4, standard: 7 },
    followUps: { online: 3, local: 1 },
    occasion: "technical job or internship interview",
  },
  {
    id: "scholarship",
    level: "secondary",
    title: "Scholarship interview",
    blurb: "Tell the panel about yourself, your goals and why you should get the scholarship.",
    source: "brief",
    sourceLabel: "A few lines about you",
    panel: ["panel-chair", "teacher", "community"],
    questions: { short: 4, standard: 6 },
    followUps: { online: 2, local: 1 },
    occasion: "scholarship interview",
  },
  {
    id: "admission",
    level: "secondary",
    title: "School admission interview",
    blurb: "Practise the interview for a new school: why you want it and what you would bring.",
    source: "brief",
    sourceLabel: "A few lines about you",
    panel: ["principal", "teacher"],
    questions: { short: 4, standard: 6 },
    followUps: { online: 2, local: 1 },
    occasion: "school admission interview",
  },
  {
    id: "project-presentation",
    level: "secondary",
    title: "Science fair or project presentation",
    blurb: "Present your project and answer the judges on your method, your results and how it could be used.",
    source: "document",
    sourceLabel: "Your project write-up",
    panel: ["science-judge", "engineer-judge"],
    questions: { short: 4, standard: 6 },
    followUps: { online: 2, local: 1 },
    occasion: "science fair or school project presentation",
  },
  {
    id: "oral-english",
    level: "secondary",
    title: "Oral English: speak on a topic",
    blurb: "Speak on a set topic as in the WAEC oral English test, then answer the examiners' questions on what you said.",
    source: "topic",
    sourceLabel: "The topic you will speak on",
    panel: ["oral-examiner", "oral-second"],
    // The talk is the one main question; what follows comes from what the student said.
    questions: { short: 1, standard: 1 },
    followUps: { online: 3, local: 1 },
    occasion: "WAEC-style oral English test (speaking on a set topic, typed for now)",
  },
];

const BY_ID = new Map(VIVA_KINDS.map((k) => [k.id, k]));

export function vivaKind(id: string): VivaKind | null {
  return BY_ID.get(id as VivaKindId) ?? null;
}

/** The kinds a student can choose. The oral English talk follows the WAEC test, so it is not for IGCSE students. */
export function kindsFor(level: EducationLevel, curriculum?: Curriculum): VivaKind[] {
  return VIVA_KINDS.filter((k) => k.level === level && !(curriculum === "igcse" && k.id === "oral-english"));
}

/** A session's kind, with the curriculum its panel should speak to. */
export function sessionKind(session: Pick<VivaSession, "kind" | "curriculum">): VivaKind | null {
  const kind = vivaKind(session.kind);
  return kind && session.curriculum ? { ...kind, curriculum: session.curriculum } : kind;
}

/** About how long a session takes, for the choice card: two minutes a question, follow-ups included. */
export function approxMinutes(kind: VivaKind, length: "short" | "standard" = "standard"): number {
  const turns = kind.source === "topic" ? 1 + kind.followUps.online : kind.questions[length] + Math.ceil(kind.followUps.online / 2);
  return Math.max(5, Math.round((turns * (kind.source === "topic" ? 3 : 2)) / 5) * 5);
}

/** Timer choices per answer, in seconds; null is no timer. */
export const TIMER_CHOICES: readonly (number | null)[] = [null, 120, 180, 300];

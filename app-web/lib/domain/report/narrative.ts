import { calibrationSentence } from "@/lib/domain/confidence/calibration";
import { evidenceLevel } from "./summary";
import type { Audience, ReportData } from "./types";

export interface ReportLine {
  kind: "strength" | "focus" | "habit" | "note";
  text: string;
}

export interface Narrative {
  headline: string;
  lines: ReportLine[];
}

const STRONG = 65;

/**
 * The words around the numbers. Student: second person and encouraging. Parent: third person, plain and
 * factual, with no cheerleading and no promise about exam results. Both only state what the data shows.
 */
export function narrate(data: ReportData, audience: Audience): Narrative {
  const parent = audience === "parent";
  const name = data.studentName.trim() || "The student";
  const who = parent ? name : "You";
  const have = parent ? "has" : "have";
  const level = evidenceLevel(data.answeredTotal);

  if (level === "none") {
    return {
      headline: parent ? `${name} has not answered any questions yet` : "Your report starts with the first question",
      lines: [{ kind: "note", text: parent ? "Progress will appear here once practice begins." : "Answer a few questions and this page fills in." }],
    };
  }

  const nouns = data.undergraduate ? "courses" : "subjects";
  const started = data.subjects.filter((s) => s.answered > 0).length;
  // For a parent, what was done. An average over a whole syllabus is low for months and reads as failure.
  const headline = parent
    ? `${name} has answered ${data.answeredTotal} question${data.answeredTotal === 1 ? "" : "s"} across ${started} ${started === 1 ? nouns.slice(0, -1) : nouns}`
    : `You are averaging ${data.overall}% mastery across ${data.subjects.length} ${nouns}`;

  const lines: ReportLine[] = [];
  const strongest = [...data.subjects].filter((s) => s.answered > 0 && s.mastery >= STRONG).sort((a, b) => b.mastery - a.mastery).slice(0, 2);
  if (strongest.length > 0) {
    lines.push({ kind: "strength", text: `${parent ? "Strongest" : "Your strongest"}: ${strongest.map((s) => `${s.name} (${s.mastery}%)`).join(" and ")}.` });
  }

  const [first] = data.focus;
  if (first) {
    const more = data.focus.length > 1 ? `, then ${data.focus.length - 1} more below` : "";
    lines.push({ kind: "focus", text: `${parent ? "Most needs attention" : "Focus next"}: ${first.topicName} in ${first.subjectName} (${first.mastery}%)${more}.` });
  }

  const { activity } = data;
  if (activity && activity.activeDays > 0) {
    lines.push({ kind: "habit", text: `${who} ${have} studied on ${activity.activeDays} of the last 30 days${activity.accuracy !== null ? `, with ${activity.accuracy}% of answers right` : ""}.` });
  }

  const calibration = calibrationSentence(data.calibration ?? null, parent ? name : undefined);
  if (calibration) lines.push({ kind: "habit", text: calibration });

  if (data.mistakesOpen > 0) {
    lines.push({
      kind: "focus",
      text: parent ? `${data.mistakesOpen} missed question${data.mistakesOpen === 1 ? " is" : "s are"} waiting to be put right.` : `${data.mistakesOpen} missed question${data.mistakesOpen === 1 ? "" : "s"} still to put right in your notebook.`,
    });
  }

  if (level === "thin") {
    lines.push({
      kind: "note",
      text: parent ? `Only ${data.answeredTotal} questions answered so far, so these figures will change a lot as practice continues.` : `Only ${data.answeredTotal} answers so far, so these figures will move a lot as you practise.`,
    });
  }

  return { headline, lines };
}

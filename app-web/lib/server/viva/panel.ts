import "server-only";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { acceptFollowUp, followUpReplySchema, mayFollowUp } from "@/lib/domain/viva/follow-up";
import { buildPlan, planReplySchema, type PlanResult } from "@/lib/domain/viva/plan";
import { persona } from "@/lib/domain/viva/personas";
import { digest, followUpPrompt, followUpSystem, planPrompt, planSystem, reportSystem, transcriptText, VIVA_PROMPT_VERSION } from "@/lib/domain/viva/prompts";
import { answered, buildReport, reportReplySchema } from "@/lib/domain/viva/report";
import type { PlannedQuestion, VivaEngine, VivaKind, VivaReport, VivaSession, VivaTurn } from "@/lib/domain/viva/types";
import { runStructuredTask } from "@/lib/server/ai/structured";
import type { TutorProvider } from "@/lib/server/ai/providers";

/**
 * The panel's three model tasks: prepare the main questions, decide on a follow-up after an answer, and write the
 * report. Each goes through runStructuredTask (validated JSON, one retry, the next provider), with the providers
 * the caller resolved through the usage meter. Each has an answer without a model: Mindspark's own notes for
 * questions, no follow-up, and no report (the page offers to try again).
 */
export interface PanelModels {
  providers: readonly TutorProvider[];
  engine: VivaEngine;
}

export async function preparePanel(session: VivaSession, kind: VivaKind, models: PanelModels, count: number): Promise<PlanResult & { limited?: LimitKind }> {
  // The oral English talk has no planned questions: what follows comes from what the student says.
  if (count <= 1) return { questions: [], dropped: 0 };
  const result = await runStructuredTask({
    task: "viva",
    schema: planReplySchema,
    system: planSystem(kind),
    prompt: planPrompt(kind, count + 2, kind.sourceLabel),
    data: [{ label: "document", text: digest(session.sections, models.engine) }],
    providers: models.providers,
    maxTokens: 1_800,
    temperature: 0.4,
    timeoutMs: models.engine === "local" ? 90_000 : 45_000,
  });
  const plan = buildPlan(result.ok ? result.value : null, kind, session.sections, count);
  return { ...plan, ...(!result.ok && result.limited ? { limited: result.limited } : {}) };
}

/** The follow-up to the answer just given, if the panel should ask one and the model wrote one that holds up. */
export async function followUpFor(session: VivaSession, kind: VivaKind, turn: VivaTurn, models: PanelModels): Promise<PlannedQuestion | null> {
  if (!mayFollowUp(session, kind, models.engine, turn) || !turn.answer) return null;
  const cite = turn.cite;
  const section = cite.from === "answer" ? null : session.sections.find((s) => s.id === cite.sectionId && s.askable);
  const askedBy = persona(turn.personaId);
  const result = await runStructuredTask({
    task: "viva",
    schema: followUpReplySchema,
    system: followUpSystem(kind),
    prompt: followUpPrompt(turn, `${askedBy.name} (${askedBy.role}, id "${askedBy.id}")`, section?.text ?? null),
    data: [...(section ? [{ label: "source", text: section.text.slice(0, models.engine === "local" ? 1_500 : 3_000) }] : []), { label: "answer", text: turn.answer }],
    providers: models.providers,
    maxTokens: 400,
    temperature: 0.4,
    timeoutMs: models.engine === "local" ? 60_000 : 25_000,
  });
  return result.ok ? acceptFollowUp(result.value, kind, session, turn) : null;
}

export type ReportOutcome = { ok: true; report: VivaReport } | { ok: false; message: string; limited?: LimitKind };

export async function writeReport(session: VivaSession, kind: VivaKind, models: PanelModels, now = new Date()): Promise<ReportOutcome> {
  if (!session.turns.some(answered)) return { ok: false, message: "There were no answers to give feedback on." };
  const aboutDocument = kind.source === "document";
  const sources = session.sections
    .filter((s) => s.askable && session.turns.some((t) => t.cite.from !== "answer" && t.cite.sectionId === s.id))
    .map((s) => `[${s.id}] ${s.title}\n${s.text.slice(0, models.engine === "local" ? 600 : 1_500)}`)
    .join("\n\n");
  const outline = session.sections.filter((s) => s.askable).map((s) => `[${s.id}] ${s.title}`).join("\n");
  const result = await runStructuredTask({
    task: "viva",
    schema: reportReplySchema,
    system: reportSystem(kind, aboutDocument),
    prompt: `The source's sections:\n${outline}\n\nThe sections the questions were about are inside <document>; the questions and the student's answers are inside <transcript>.`,
    data: [
      { label: "document", text: sources || outline },
      { label: "transcript", text: transcriptText(session.turns) },
    ],
    providers: models.providers,
    maxTokens: 2_400,
    temperature: 0.2,
    timeoutMs: models.engine === "local" ? 120_000 : 60_000,
  });
  if (!result.ok) return { ok: false, message: result.reason, ...(result.limited ? { limited: result.limited } : {}) };
  return { ok: true, report: buildReport(result.value, session, kind, { source: result.source === "ollama" ? "local" : "online", promptVersion: VIVA_PROMPT_VERSION, createdAt: now.toISOString() }) };
}

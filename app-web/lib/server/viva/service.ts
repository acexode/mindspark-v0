import "server-only";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { advance, currentTurn, endEarly, recordAnswer, startSession, type AnswerInput } from "@/lib/domain/viva/flow";
import { vivaKind } from "@/lib/domain/viva/kinds";
import { openingQuestion } from "@/lib/domain/viva/panel-notes";
import { toSessionView, type SessionView } from "@/lib/domain/viva/view";
import type { VivaSession } from "@/lib/domain/viva/types";
import { vivaModels, type VivaModels } from "./models";
import { followUpFor, preparePanel, writeReport } from "./panel";
import { changeVivaSession, getVivaSession } from "./store";

/**
 * A session's steps, for the server actions. Each reads the session, does any slow model work outside the
 * session's lock, then writes through `changeVivaSession`, checking the session is still where it was (a second tab,
 * a double click) so nothing is asked or answered twice. The clock is always the server's.
 */
export type StepOutcome = { ok: true; view: SessionView; limited?: LimitKind } | { ok: false; message: string; limited?: LimitKind; needsModel?: boolean };

const GONE = "That session is no longer here.";

/** Tests pass their own models; otherwise the student's, through the usage meter. */
type ModelsFor = () => Promise<VivaModels>;

export async function beginVivaSession(profileId: string, id: string, models: ModelsFor = vivaModels, now = () => new Date()): Promise<StepOutcome> {
  const session = await getVivaSession(profileId, id);
  const kind = session && vivaKind(session.kind);
  if (!session || !kind) return { ok: false, message: GONE };
  if (session.status !== "ready") return { ok: true, view: toSessionView(session) };

  const { providers, engine, limited } = await models();
  if (!engine) {
    return {
      ok: false,
      needsModel: true,
      ...(limited ? { limited } : {}),
      message: "The panel needs a model to run, and none is available just now. Your list of likely questions works without one.",
    };
  }
  const plan = await preparePanel(session, kind, { providers, engine }, kind.questions[session.settings.length]);
  const opening = openingQuestion(kind, session.sections, session.source.topic);
  const saved = await changeVivaSession(profileId, id, (current) => (current.status === "ready" ? startSession(current, opening, plan.questions, engine, plan.dropped, now()) : null));
  const latest = saved ?? (await getVivaSession(profileId, id));
  if (!latest) return { ok: false, message: GONE };
  return { ok: true, view: toSessionView(latest), ...(limited || plan.limited ? { limited: limited ?? plan.limited } : {}) };
}

export async function answerVivaTurn(
  profileId: string,
  id: string,
  turnId: string,
  input: AnswerInput,
  models: ModelsFor = vivaModels,
  now = () => new Date(),
): Promise<StepOutcome> {
  // The answer is saved first, so a slow or failed model never loses what the student wrote.
  const answeredSession = await changeVivaSession(profileId, id, (current) => recordAnswer(current, turnId, input, now()));
  if (!answeredSession) {
    const session = await getVivaSession(profileId, id);
    if (!session) return { ok: false, message: GONE };
    // Already answered (a double click): show where the session is now.
    return { ok: true, view: toSessionView(session) };
  }
  const kind = vivaKind(answeredSession.kind);
  const turn = answeredSession.turns.at(-1);
  if (!kind || !turn) return { ok: false, message: GONE };

  let limited: LimitKind | null = null;
  let followUp = null;
  if (input.kind === "answer" && answeredSession.engine) {
    const resolved = await models();
    limited = resolved.limited;
    // The session keeps the engine it started with; if that model is gone now, the panel simply moves on.
    if (resolved.engine) followUp = await followUpFor(answeredSession, kind, turn, { providers: resolved.providers, engine: answeredSession.engine });
  }
  const moved = await changeVivaSession(profileId, id, (current) => {
    const last = current.turns.at(-1);
    // Move on only from this very answer: if the session moved meanwhile, leave it.
    if (current.status !== "live" || !last || last.id !== turnId || currentTurn(current)) return null;
    return advance(current, followUp, now());
  });
  const latest = moved ?? (await getVivaSession(profileId, id));
  if (!latest) return { ok: false, message: GONE };
  return { ok: true, view: toSessionView(latest), ...(limited ? { limited } : {}) };
}

export async function endVivaEarly(profileId: string, id: string, now = () => new Date()): Promise<StepOutcome> {
  const saved = await changeVivaSession(profileId, id, (current) => (current.status === "live" ? endEarly(current, now()) : null));
  const latest = saved ?? (await getVivaSession(profileId, id));
  return latest ? { ok: true, view: toSessionView(latest) } : { ok: false, message: GONE };
}

/** Writes the report once a session is finished. Writing it again (a newer prompt) replaces it. */
export async function reportVivaSession(profileId: string, id: string, models: ModelsFor = vivaModels, now = () => new Date()): Promise<StepOutcome> {
  const session: VivaSession | null = await getVivaSession(profileId, id);
  const kind = session && vivaKind(session.kind);
  if (!session || !kind) return { ok: false, message: GONE };
  if (session.status !== "finished") return { ok: false, message: "Finish the session first." };
  if (session.report) return { ok: true, view: toSessionView(session) };

  const { providers, engine, limited } = await models();
  if (!engine) return { ok: false, needsModel: true, ...(limited ? { limited } : {}), message: "Feedback needs a model, and none is available just now. Your answers are saved; try again later." };
  const outcome = await writeReport(session, kind, { providers, engine: session.engine ?? engine }, now());
  if (!outcome.ok) return { ok: false, message: outcome.message, ...(outcome.limited ? { limited: outcome.limited } : {}) };
  const saved = await changeVivaSession(profileId, id, (current) => (current.status === "finished" && !current.report ? { ...current, report: outcome.report, updatedAt: now().toISOString() } : null));
  const latest = saved ?? (await getVivaSession(profileId, id));
  return latest ? { ok: true, view: toSessionView(latest) } : { ok: false, message: GONE };
}

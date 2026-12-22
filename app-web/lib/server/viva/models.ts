import "server-only";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { VivaEngine } from "@/lib/domain/viva/types";
import { resolveCloudModel } from "@/lib/server/ai/cloud-models";
import { tutorProviders, type TutorProvider } from "@/lib/server/ai/providers";
import { meter } from "@/lib/server/ai/usage/meter";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { ollamaUp } from "@/lib/server/teach-back/model";

/**
 * Who can run the panel for this student. An online model is recommended (a panel leans on understanding a whole
 * document); the local model runs a simpler one; with neither, the page offers the printable list of likely questions.
 * Online first, through the usage meter (feature "viva", study bucket).
 */
export interface VivaModels {
  providers: TutorProvider[];
  /** null: no model can run a panel right now. */
  engine: VivaEngine | null;
  /** Set when the operator's online model was left out because today's allowance or ceiling is used up. */
  limited: LimitKind | null;
}

export async function vivaModels(options: { probeLocal?: boolean } = {}): Promise<VivaModels> {
  const key = (await getTutorKey()) ?? undefined;
  const model = key ? await resolveCloudModel(key) : undefined;
  const { providers, limited } = await meter("viva", tutorProviders(process.env, key, model, "careful"));
  const online = providers.filter((p) => p.name !== "ollama");
  const local = providers.filter((p) => p.name === "ollama");
  const ordered = [...online, ...local];
  if (online.length > 0) return { providers: ordered, engine: "online", limited };
  const up = local.length > 0 && (options.probeLocal === false ? true : await ollamaUp());
  return { providers: ordered, engine: up ? "local" : null, limited };
}

/** Cheap: what the setup page should say, without calling a model. */
export async function vivaEngineNow(): Promise<{ engine: VivaEngine | null; limited: LimitKind | null }> {
  const { engine, limited } = await vivaModels();
  return { engine, limited };
}

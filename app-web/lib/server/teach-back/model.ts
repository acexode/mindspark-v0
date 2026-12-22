import "server-only";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";
import { tutorProviders } from "@/lib/server/ai/providers";

/**
 * Whether a model could mark a teach-back right now. It only decides whether lessons with no written key points
 * offer the feature at all; lessons with key points always offer it (the quick check needs no model).
 *
 * An online model counts when it is configured. The local one counts when Ollama answers on its port: a refused
 * connection fails at once, and the answer is remembered briefly so a page load does not ask every time.
 */
const PROBE_MS = 600;
const REMEMBER_MS = 60_000;
let probed: { at: number; up: boolean } | null = null;

export async function ollamaUp(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (probed && Date.now() - probed.at < REMEMBER_MS) return probed.up;
  const base = (env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/+$/, "");
  let up = false;
  try {
    const response = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(PROBE_MS), cache: "no-store" });
    up = response.ok;
  } catch {
    up = false;
  }
  probed = { at: Date.now(), up };
  return up;
}

export async function teachBackModelAvailable(): Promise<boolean> {
  const key = await getTutorKey();
  const providers = tutorProviders(process.env, key ?? undefined);
  if (providers.some((p) => p.name !== "ollama")) return true;
  return providers.some((p) => p.name === "ollama") && (await ollamaUp());
}

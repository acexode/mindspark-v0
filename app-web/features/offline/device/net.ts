import { setState } from "./state";

/** No reply from our server in time, or a reply that is not ours (a hotel or campus Wi-Fi page). */
export class Unreachable extends Error {}

const API = "/api/v1/offline";

/** Asks our server, and notes whether it answered. Any reply that is ours counts as being online, refusals too. */
export async function ask(path: string, init: RequestInit = {}, waitMs = 30_000): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), waitMs);
  try {
    const reply = await fetch(`${API}${path}`, { ...init, cache: "no-store", credentials: "same-origin", signal: stop.signal });
    // Read inside the time limit too: a connection can die half way through a topic.
    const body = reply.status === 304 ? null : await reply.text();
    const ours = reply.status === 304 || (reply.headers.get("content-type") ?? "").includes("json");
    if (!ours || reply.status >= 500) throw new Unreachable();
    setState({ online: true });
    return new Response(body, { status: reply.status, headers: reply.headers });
  } catch {
    setState({ online: false });
    throw new Unreachable();
  } finally {
    clearTimeout(timer);
  }
}

/** Is our server there? The smallest thing it serves, asked past every cache. */
export async function reachable(): Promise<boolean> {
  let there = false;
  try {
    const reply = await fetch("/manifest.webmanifest", { method: "HEAD", cache: "no-store", credentials: "omit", signal: AbortSignal.timeout?.(8_000) });
    there = reply.ok && (reply.headers.get("content-type") ?? "").includes("json");
  } catch {
    there = false;
  }
  setState({ online: there });
  return there;
}

export async function reasonOf(reply: Response): Promise<string> {
  const body = (await reply.json().catch(() => null)) as { reason?: unknown } | null;
  return typeof body?.reason === "string" ? body.reason : "";
}

/** How long a "slow down" reply asks us to wait. */
export const waitFor = (reply: Response): number => Math.min(120, Math.max(5, Number(reply.headers.get("retry-after")) || 20)) * 1000;
export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

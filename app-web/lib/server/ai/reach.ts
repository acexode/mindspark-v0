import net from "node:net";
import { STUDENT_CLOUD_BASE_URL } from "@/lib/domain/tutor/cloud-key";

/**
 * Whether a model's address answers at all, asked in the background on a school server or a laptop. There the internet
 * comes and goes, and finding out by asking a model means a student watching a spinner until a timeout: Windows alone takes
 * two seconds to say that nothing listens on a port, and far longer to say that a name can't be looked up. So
 * `tutorProviders` leaves out what is known to be down, and every feature goes straight to what it does without a model.
 *
 * Only that a connection opens is checked: nothing is sent, and nothing is said about any student.
 */
const EVERY_MS = 20_000;
const PATIENCE_MS = 2_500;
/** What Windows itself asks to see whether it is online. */
const INTERNET = "http://www.msftconnecttest.com";

const OPENAI = "https://api.openai.com";

interface ReachState {
  up: Map<string, boolean>;
  asking: Set<string>;
  watching: boolean;
}
const key = Symbol.for("mindspark.ai.reach");
const holder = globalThis as typeof globalThis & { [key]?: ReachState };
const state = (): ReachState => (holder[key] ??= { up: new Map(), asking: new Set(), watching: false });

const placeOf = (url: string): { id: string; host: string; port: number } | null => {
  try {
    const { protocol, hostname, port } = new URL(url);
    const at = Number(port) || (protocol === "https:" ? 443 : 80);
    return { id: `${hostname}:${at}`, host: hostname.replace(/^\[|\]$/g, ""), port: at };
  } catch {
    return null;
  }
};

export function answers(host: string, port: number, patienceMs = PATIENCE_MS): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (up: boolean) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(up);
    };
    const timer = setTimeout(() => done(false), patienceMs);
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

async function ask(url: string): Promise<void> {
  const place = placeOf(url);
  const { up, asking } = state();
  if (!place || asking.has(place.id)) return;
  asking.add(place.id);
  try {
    up.set(place.id, await answers(place.host, place.port));
  } finally {
    asking.delete(place.id);
  }
}

export const ollamaUrl = (env: Record<string, string | undefined> = process.env): string => env.OLLAMA_BASE_URL ?? "http://localhost:11434";

export async function lookAround(env: Record<string, string | undefined> = process.env): Promise<void> {
  await Promise.all([INTERNET, ollamaUrl(env), env.CLOUD_AI_BASE_URL ?? STUDENT_CLOUD_BASE_URL, ...(env.OPENAI_API_KEY ? [OPENAI] : [])].map(ask));
}

export async function watchReach(): Promise<void> {
  if (state().watching) return;
  state().watching = true;
  setInterval(() => void lookAround(), EVERY_MS).unref();
  await lookAround();
}

/** True only when it has been asked and did not answer. Nothing is ever known to be down where nobody is watching. */
export function isDown(url: string): boolean {
  const place = placeOf(url);
  return place !== null && state().up.get(place.id) === false;
}

export const openaiDown = (): boolean => isDown(OPENAI);
export const internetUp = (): boolean => state().watching && !isDown(INTERNET);

/** Tests only. */
export function resetReachForTests(known: Record<string, boolean> = {}): void {
  holder[key] = { up: new Map(Object.entries(known)), asking: new Set(), watching: false };
}

import { transact } from "./db";
import { exclusively } from "./locks";

/** The worker serves pictures from here. The name is in public/offline-worker.js too. */
export const PICTURES = "ms-pictures";
const AT_ONCE = 4;

/**
 * Keeps these pictures. One our server does not have is passed over (the topic is still worth having); no connection
 * throws, so a topic is never marked saved without its pictures. `fresh` asks again for ones already kept.
 */
export async function keepPictures(paths: readonly string[], fresh: boolean, onEach: () => void): Promise<void> {
  const cache = await caches.open(PICTURES);
  const left = [...paths];
  const worker = async () => {
    for (let path = left.shift(); path !== undefined; path = left.shift()) {
      if (fresh || !(await cache.match(path))) {
        const reply = await fetch(path, { credentials: "omit", signal: AbortSignal.timeout?.(60_000), ...(fresh ? { cache: "no-cache" as const } : {}) });
        if (reply.status >= 500) throw new Error("picture not reachable");
        if (reply.ok && (reply.headers.get("content-type") ?? "").startsWith("image/")) await cache.put(path, reply);
      }
      onEach();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

/** Lets go of pictures no saved topic uses, left by a removed topic or a download that stopped half way. */
export function prunePictures(): Promise<void> {
  return exclusively("save", async () => {
    if (!(await caches.has(PICTURES))) return;
    const rows = await transact(["topics"], "readonly", ({ topics }) => topics.all([]));
    const used = new Set(rows.flatMap((row) => row.assets));
    const cache = await caches.open(PICTURES);
    for (const request of await cache.keys()) if (!used.has(new URL(request.url).pathname)) await cache.delete(request);
  });
}

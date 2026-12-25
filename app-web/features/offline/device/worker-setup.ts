import { PICTURES } from "./pictures";

const WORKER = "/sw.js";
/** Caches the worker made, and those of the one from before it ("mindspark-v1", "mindspark-v2"). */
const ours = (name: string): boolean => name === PICTURES || name.startsWith("ms-shell-") || name.startsWith("mindspark-v");

/** The worker is for the real build only: under `next dev` it would keep pages that change with every save. */
const inUse = process.env.NODE_ENV === "production";

let installing: Promise<unknown> | null = null;

/** Puts the worker in place, or looks for a newer one. Never throws: without it topics still save, and it is tried again on the next page. */
export async function installWorker(): Promise<void> {
  if (!inUse) return;
  installing ??= navigator.serviceWorker.register(WORKER, { scope: "/", updateViaCache: "none" }).catch((error: unknown) => {
    installing = null;
    console.warn("[offline] the offline page could not be kept:", error instanceof Error ? error.message : error);
  });
  await installing;
}

const giveUp = (ms: number): Promise<null> => new Promise((resolve) => setTimeout(() => resolve(null), ms));

/** Waits until the offline page and its fonts are in place, so "saved" means it opens. Gives up on a very poor connection. */
export async function workerReady(waitMs = 60_000): Promise<boolean> {
  if (!inUse) return true;
  await installWorker();
  const registration = await Promise.race([navigator.serviceWorker.ready, giveUp(waitMs)]);
  if (!registration?.active) return false;
  const channel = new MessageChannel();
  const kept = new Promise<boolean>((resolve) => {
    channel.port1.onmessage = (event) => resolve(event.data === true);
  });
  registration.active.postMessage({ type: "fonts", dyslexic: document.documentElement.dataset.dyslexia !== undefined }, [channel.port2]);
  return (await Promise.race([kept, giveUp(waitMs)])) === true;
}

export async function removeWorker(): Promise<void> {
  installing = null;
  for (const registration of await navigator.serviceWorker.getRegistrations()) {
    const script = (registration.active ?? registration.waiting ?? registration.installing)?.scriptURL;
    if (script && new URL(script).pathname === WORKER) await registration.unregister();
  }
  for (const name of await caches.keys()) if (ours(name)) await caches.delete(name);
}

import { transact } from "./db";
import { exclusively } from "./locks";
import { PICTURES } from "./pictures";

const WORKER = "/sw.js";
/** Caches the worker made, and those of the one from before it ("mindspark-v1", "mindspark-v2"). */
const ours = (name: string): boolean => name === PICTURES || name.startsWith("ms-shell-") || name.startsWith("mindspark-v");

/** The worker is for the real build only: under `next dev` it would keep pages that change with every save. */
const inUse = process.env.NODE_ENV === "production";

const giveUp = (ms: number): Promise<null> => new Promise((resolve) => setTimeout(() => resolve(null), ms));

const register = (): Promise<ServiceWorkerRegistration> => navigator.serviceWorker.register(WORKER, { scope: "/", updateViaCache: "none" });

/** The worker once it is in charge, or null if it gave up. Not `serviceWorker.ready`, which goes on naming a worker since removed. */
function active(worker: ServiceWorker | null): Promise<ServiceWorker | null> {
  if (!worker || worker.state === "redundant") return Promise.resolve(null);
  if (worker.state === "activated") return Promise.resolve(worker);
  return new Promise((resolve) => {
    // A new worker asks to take over by itself, but Edge loses that request now and then (about one time in five here)
    // and it would wait until every page of ours is closed. Asked again, it goes at once.
    const asking = setInterval(() => {
      if (worker.state === "installed") worker.postMessage({ type: "take over" });
    }, 1_000);
    worker.addEventListener("statechange", () => {
      if (worker.state !== "activated" && worker.state !== "redundant") return;
      clearInterval(asking);
      resolve(worker.state === "activated" ? worker : null);
    });
  });
}

const watched = new WeakSet<ServiceWorkerRegistration>();
/** Sees a new build's worker through, whenever the browser finds it. */
function watch(registration: ServiceWorkerRegistration): void {
  void active(registration.installing ?? registration.waiting);
  if (watched.has(registration)) return;
  watched.add(registration);
  registration.addEventListener("updatefound", () => void active(registration.installing));
}

export type Kept = "kept" | "full" | "failed";
/** All of it is under a megabyte; a slow connection still gets there. */
const KEEP_MS = 240_000;

/** Keeps the offline page, its files and fonts, so "saved" means it opens. Says why not when it cannot. */
export async function keepOfflinePage(): Promise<Kept> {
  if (!inUse) return "kept";
  try {
    const registration = await register();
    watch(registration);
    // An earlier build's worker, or one from before offline study, is replaced first if there is a newer one.
    if (registration.active) await registration.update().catch(() => {});
    const newest = registration.installing ?? registration.waiting;
    const worker = await Promise.race([active(newest).then((ready) => ready ?? active(registration.active)), giveUp(KEEP_MS)]);
    if (!worker) return "failed";
    const channel = new MessageChannel();
    const answer = new Promise<Kept>((resolve) => {
      channel.port1.onmessage = (event) => resolve(event.data as Kept);
    });
    worker.postMessage({ type: "keep", dyslexic: document.documentElement.dataset.dyslexia !== undefined }, [channel.port2]);
    return (await Promise.race([answer, giveUp(KEEP_MS)])) ?? "failed";
  } catch (error) {
    console.warn("[offline] the offline page could not be kept:", error instanceof Error ? error.message : error);
    return "failed";
  }
}

/**
 * The worker stays only while this student has a topic saved or work waiting here; everyone else has none, and without a
 * connection sees the browser's own page. Called whenever that may have changed. Waits its turn behind a topic being
 * saved, so it never takes away what that topic needs.
 */
export async function settleWorker(owner: string): Promise<void> {
  try {
    await exclusively("save", async () => {
      const needed = await transact(["topics", "events"], "readonly", async ({ topics, events }) => (await topics.count([owner])) + (await events.count([owner])) > 0);
      if (!needed) await removeWorker();
      else if (inUse && !(await caches.match("/offline"))) await keepOfflinePage(); // the browser cleared it away
      else if (inUse) watch(await register());
    });
  } catch (error) {
    console.warn("[offline]", error instanceof Error ? error.message : error);
  }
}

export async function removeWorker(): Promise<void> {
  for (const registration of await navigator.serviceWorker.getRegistrations()) {
    const script = (registration.active ?? registration.waiting ?? registration.installing)?.scriptURL;
    if (script && new URL(script).pathname === WORKER) await registration.unregister();
  }
  for (const name of await caches.keys()) if (ours(name)) await caches.delete(name);
}

import { OWNED_STORES, startingWith, transact } from "./db";
import { prunePictures } from "./pictures";
import { setState } from "./state";
import type { SavedTopic } from "./types";
import { removeWorker, settleWorker } from "./worker-setup";

/** Whose work this page keeps. `online` pages know from the server; /offline goes by who was here last. */
export interface Session {
  owner: string;
  device: string;
}

/** What the server wrote into the page: whose it is, and whether saving is offered here (components/offline-owner.tsx). */
function fromPage(): { owner: string; offered: boolean } | null {
  const mark = typeof document === "undefined" ? null : document.querySelector<HTMLElement>("[data-offline-owner]");
  return mark ? { owner: mark.dataset.offlineOwner ?? "", offered: mark.dataset.offlineOffered !== "no" } : null;
}

export const isStudentPage = (): boolean => fromPage() !== null;

const able = (): boolean => window.isSecureContext && "serviceWorker" in navigator && "indexedDB" in window && "caches" in window && typeof crypto.randomUUID === "function";

let current: { key: string; session: Promise<Session | null> } | null = null;
/** Set while an account is being left, so nothing on the page starts keeping things for it again. */
let leaving = false;

/** Finds out whose device this is, once per page and again whenever that changes. Null: nothing can be kept here. */
export function session(): Promise<Session | null> {
  if (leaving) return Promise.resolve(null);
  const page = fromPage();
  const key = page ? `${page.owner}|${page.offered}` : "last here";
  if (current?.key !== key) {
    const starting = begin(page).catch((error: unknown) => {
      // A private window, or a browser told to keep nothing.
      console.warn("[offline] this browser can't keep topics:", error instanceof Error ? error.message : error);
      setState({ supported: false });
      return null;
    });
    current = { key, session: starting };
  }
  return current.session;
}

async function begin(page: { owner: string; offered: boolean } | null): Promise<Session | null> {
  setState({ saved: [], waiting: 0, lastSent: null, problem: null });
  if (!able()) {
    setState({ supported: false });
    return null;
  }
  if (page && !page.offered) {
    setState({ supported: false });
    await switchedOff();
    return null;
  }
  const { owner, device, changed } = await transact(["meta", ...OWNED_STORES], "readwrite", async (tables) => {
    const known = (await tables.meta.get("device")) as string | undefined;
    const id = known ?? crypto.randomUUID();
    if (!known) await tables.meta.put(id, "device");
    const last = ((await tables.meta.get("owner")) as string | undefined) ?? "";
    const now = page?.owner ?? last;
    if (now && now !== last) {
      // Somebody else. The last student's topics go; answers they have not sent stay under their name until they are back.
      await tables.meta.put(now, "owner");
      for (const name of OWNED_STORES) for (const row of await tables[name].all([])) if (row.owner !== now) await tables[name].remove(startingWith([row.owner]));
    }
    return { owner: now, device: id, changed: Boolean(now && now !== last) };
  });
  setState({ supported: true });
  if (!owner) return null;
  await reload(owner);
  if (changed) void prunePictures().catch(() => {});
  if (page) void settleWorker(owner);
  return { owner, device };
}

/** Reads what is kept into the page's state. */
export async function reload(owner: string): Promise<void> {
  const { rows, waiting } = await transact(["topics", "events"], "readonly", async ({ topics, events }) => ({ rows: await topics.all([owner]), waiting: await events.count([owner]) }));
  const saved = rows
    .map(({ id, version, subject, topic, lessons, questions, bytes, savedAt, lockedBy }): SavedTopic => ({ id, version, subject, topic, lessons, questions, bytes, savedAt, lockedBy }))
    .sort((a, b) => a.subject.name.localeCompare(b.subject.name) || a.topic.order - b.topic.order);
  setState({ saved, waiting });
}

/** Offline study is not offered here any more: no worker, no saved topics. Unsent answers are kept, in case it comes back. */
export async function switchedOff(): Promise<void> {
  setState({ supported: false, saved: [] });
  await removeWorker();
  await transact(["meta", ...OWNED_STORES], "readwrite", async (tables) => {
    await tables.meta.remove("owner");
    for (const name of OWNED_STORES) await tables[name].remove(startingWith([]));
  });
}

/** Stops keeping anything for whoever is here, until a page for a signed-in student opens again. */
export function leave(): void {
  leaving = true;
  current = null;
}

export function arrive(): void {
  if (leaving) current = null;
  leaving = false;
}

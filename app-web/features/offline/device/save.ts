import { PACK_FORMAT, type OfflinePack, type PackListing } from "@/lib/domain/offline/types";
import { isFull, transact } from "./db";
import { announce } from "./tabs";
import { exclusively } from "./locks";
import { ask, sleep, Unreachable, waitFor } from "./net";
import { keepPictures, prunePictures } from "./pictures";
import { reload, session, switchedOff, type Session } from "./session";
import { getState, setState } from "./state";
import { keepOfflinePage, settleWorker } from "./worker-setup";

export type ListedPack = PackListing["packs"][number];

/** The page is somebody else's now, or nobody's: nothing may be kept under the name it started with. */
class NotTheirs extends Error {}

const TOPICS_AT_ONCE = 2;

/** Asks, waiting politely when told to slow down. */
async function askPatiently(path: string): Promise<Response> {
  for (let tries = 0; ; tries += 1) {
    const reply = await ask(path, {}, 60_000);
    if (reply.status !== 429 || tries >= 5) return reply;
    await sleep(waitFor(reply));
  }
}

export async function listing(subjectSlug: string, who: Session): Promise<ListedPack[]> {
  const reply = await askPatiently(`/packs?subject=${encodeURIComponent(subjectSlug)}`);
  if (reply.status === 401 || reply.status === 403) throw new NotTheirs();
  const body = (await reply.json()) as Partial<PackListing> & { reason?: string };
  if (reply.status === 404 && body.reason === "off") {
    await switchedOff();
    return [];
  }
  if (!reply.ok || !Array.isArray(body.packs)) return [];
  if (body.owner !== who.owner) throw new NotTheirs();
  return body.packs;
}

/**
 * Brings one topic and its pictures, then keeps all of it in one step. If the connection, the phone or the student stops
 * half way, whatever was there before is still there and nothing half saved is ever listed. False when our server no
 * longer has it.
 */
export async function download(who: Session, listed: ListedPack, fresh: boolean, onStep: (done: number, of: number) => void = () => {}): Promise<boolean> {
  const reply = await askPatiently(`/packs/${encodeURIComponent(listed.id)}`);
  if (reply.status === 401 || reply.status === 403) throw new NotTheirs();
  if (!reply.ok) return false;
  if (reply.headers.get("x-offline-owner") !== who.owner) throw new NotTheirs();
  const pack = (await reply.json()) as OfflinePack;
  if (pack.format !== PACK_FORMAT) return false; // a newer server than this page: the next visit brings the page that reads it
  const of = 1 + pack.assets.length;
  let done = 1;
  onStep(done, of);
  await keepPictures(pack.assets, fresh, () => onStep((done += 1), of));
  await transact(["meta", "topics", "packs", "passes", "events"], "readwrite", async ({ meta, topics, packs, passes, events }) => {
    if ((await meta.get("owner")) !== who.owner) throw new NotTheirs();
    await packs.put({ owner: who.owner, id: pack.id, pack });
    await topics.put({
      owner: who.owner,
      id: pack.id,
      version: pack.version,
      subject: pack.subject,
      topic: pack.topic,
      lessons: listed.lessons,
      questions: listed.questions,
      bytes: listed.bytes,
      savedAt: new Date().toISOString(),
      lockedBy: pack.lockedBy,
      assets: pack.assets,
    });
    // Everything has been sent and the server still has it locked, so the pass counted here did not stand.
    if (pack.lockedBy && (await events.count([who.owner])) === 0) await passes.remove([who.owner, pack.lockedBy.topicId]);
  });
  return true;
}

/** Saves topics of one subject for studying without a connection. Resolves when done; what went wrong is in `problem`. */
export async function saveTopics(subjectSlug: string, topicIds: string[]): Promise<void> {
  const who = await session();
  const wanted = [...new Set(topicIds)].filter((id) => !getState().busy.some((busy) => busy.id === id));
  if (!who || wanted.length === 0) return;
  setState(({ busy }) => ({ problem: null, busy: [...busy, ...wanted.map((id) => ({ id, done: 0, of: 1 }))] }));
  const finished = (id: string) => setState(({ busy }) => ({ busy: busy.filter((entry) => entry.id !== id) }));
  try {
    // Asks the browser not to clear this away when the phone runs low. It may say no; saving works either way.
    void navigator.storage?.persist?.().catch(() => false);
    await exclusively("save", async () => {
      const available = await listing(subjectSlug, who);
      const kept = new Map(getState().saved.map((topic) => [topic.id, topic.version]));
      const left = wanted.flatMap((id) => available.find((entry) => entry.id === id && kept.get(id) !== entry.version) ?? []);
      for (const id of wanted) if (!left.some((entry) => entry.id === id)) finished(id);
      // First, so a topic is never called saved while the page that opens it is missing.
      const page = left.length > 0 ? await keepOfflinePage() : "kept";
      if (page === "full") throw new DOMException("no room for the offline page", "QuotaExceededError");
      if (page === "failed") throw new Unreachable();
      let stopped = false;
      const worker = async () => {
        for (let next = left.shift(); next && !stopped; next = left.shift()) {
          const { id } = next;
          try {
            await download(who, next, kept.has(id), (done, of) => setState(({ busy }) => ({ busy: busy.map((entry) => (entry.id === id ? { id, done, of } : entry)) })));
          } catch (error) {
            stopped = true;
            throw error;
          }
          await reload(who.owner);
          finished(id);
        }
      };
      const results = await Promise.allSettled(Array.from({ length: TOPICS_AT_ONCE }, worker));
      const failed = results.find((result) => result.status === "rejected");
      if (failed) throw failed.reason;
    });
  } catch (error) {
    setState({ problem: isFull(error) ? "full" : error instanceof NotTheirs ? "signed-out" : "network" });
    await prunePictures().catch(() => {});
    if (getState().saved.length === 0) await settleWorker(who.owner);
  } finally {
    for (const id of wanted) finished(id);
    announce();
  }
}

export async function removeTopics(topicIds: string[]): Promise<void> {
  const who = await session();
  if (!who) return;
  await transact(["topics", "packs"], "readwrite", async ({ topics, packs }) => {
    for (const id of topicIds) {
      await topics.remove([who.owner, id]);
      await packs.remove([who.owner, id]);
    }
  });
  if (getState().problem === "full") setState({ problem: null });
  await reload(who.owner);
  announce();
  // Both wait their turn behind any topic being saved.
  void prunePictures().catch(() => {});
  if (getState().saved.length === 0) void settleWorker(who.owner);
}

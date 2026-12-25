import type { OfflineEvent, OfflinePack } from "@/lib/domain/offline/types";
import type { SavedTopic } from "./types";

/**
 * What this browser keeps, in IndexedDB. Every row but `meta` starts its key with the owner, so one student's work can
 * never be read as another's. The worker (public/offline-worker.js) reads `meta` and `topics`: change them together.
 */
export const DB_NAME = "mindspark-offline";
const DB_VERSION = 1;

export interface TopicRow extends SavedTopic {
  owner: string;
  assets: string[];
}
export interface Rows {
  /** "owner", "device", "seq", and "checked:<subject slug>": the day its topics were last compared with ours. */
  meta: string | number;
  topics: TopicRow;
  packs: { owner: string; id: string; pack: OfflinePack };
  events: { owner: string; seq: number; event: OfflineEvent };
  /** Questions answered on this device. */
  done: { owner: string; topicId: string; q: string };
  /** Topics whose whole-topic practice reached the pass mark here. */
  passes: { owner: string; topicId: string };
  /** Practices under way: question id to whether it was right. */
  sessions: { owner: string; session: string; answers: Record<string, boolean> };
}
export type StoreName = keyof Rows;
type Key = string | number | (string | number)[];

const KEY_PATHS = {
  topics: ["owner", "id"],
  packs: ["owner", "id"],
  events: ["owner", "seq"],
  done: ["owner", "topicId", "q"],
  passes: ["owner", "topicId"],
  sessions: ["owner", "session"],
} as const satisfies Record<Exclude<StoreName, "meta">, readonly string[]>;

/** Everything of an owner's but the events they have not sent. */
export const OWNED_STORES = ["topics", "packs", "done", "passes", "sessions"] as const;

export interface Table<N extends StoreName> {
  get(key: Key): Promise<Rows[N] | undefined>;
  /** Rows whose key starts with these parts, in key order. */
  all(start: (string | number)[], limit?: number): Promise<Rows[N][]>;
  count(start: (string | number)[]): Promise<number>;
  /** `key` is only for `meta`; the other stores read it from the row. */
  put(row: Rows[N], key?: string): Promise<void>;
  remove(key: Key | IDBKeyRange): Promise<void>;
}

/** Every key beginning with these parts: an empty list sorts after any text or number. */
export const startingWith = (start: (string | number)[]): IDBKeyRange => IDBKeyRange.bound(start, [...start, []]);

const answered = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });

let opened: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("meta");
      for (const [name, keyPath] of Object.entries(KEY_PATHS)) request.result.createObjectStore(name, { keyPath: [...keyPath] });
    };
    request.onsuccess = () => {
      const db = request.result;
      const forget = () => {
        opened = null;
      };
      // Another tab wants to change or delete the database, or the browser closed it on us: open it again when next needed.
      db.onversionchange = () => {
        db.close();
        forget();
      };
      db.onclose = forget;
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB is not available"));
    request.onblocked = () => reject(new Error("IndexedDB is busy in another tab"));
  }).catch((error: unknown) => {
    opened = null;
    throw error;
  });
  return opened;
}

function table<N extends StoreName>(store: IDBObjectStore): Table<N> {
  return {
    get: (key) => answered(store.get(key)) as Promise<Rows[N] | undefined>,
    all: (start, limit) => answered(store.getAll(startingWith(start), limit)) as Promise<Rows[N][]>,
    count: (start) => answered(store.count(startingWith(start))),
    put: async (row, key) => void (await answered(store.put(row, key))),
    remove: async (key) => void (await answered(store.delete(key))),
  };
}

/**
 * Runs `work` as one transaction: all of it is kept, or, if anything fails or the tab closes, none of it. Wait only for
 * the tables inside `work`; waiting for anything else (a download) ends the transaction early.
 */
export async function transact<N extends StoreName, T>(names: readonly N[], mode: IDBTransactionMode, work: (tables: { [K in N]: Table<K> }) => Promise<T>): Promise<T> {
  let tx: IDBTransaction;
  try {
    tx = (await open()).transaction([...names], mode);
  } catch {
    opened = null; // a connection the browser had dropped (phones do this in the background): once more, afresh
    tx = (await open()).transaction([...names], mode);
  }
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB gave up"));
  });
  finished.catch(() => {}); // reported below, once
  const tables = Object.fromEntries(names.map((name) => [name, table(tx.objectStore(name))])) as unknown as { [K in N]: Table<K> };
  let result: T;
  try {
    result = await work(tables);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // already over
    }
    throw error;
  }
  await finished;
  return result;
}

/** The phone is out of room, or the browser's share of it is used up. */
export const isFull = (error: unknown): boolean => error instanceof DOMException && (error.name === "QuotaExceededError" || error.code === 22);

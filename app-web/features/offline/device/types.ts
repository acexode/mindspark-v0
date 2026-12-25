import type { OfflineEvent, OfflinePack, SyncResult } from "@/lib/domain/offline/types";

export interface SavedTopic {
  id: string;
  version: string;
  subject: OfflinePack["subject"];
  topic: OfflinePack["topic"];
  lessons: number;
  questions: number;
  bytes: number;
  savedAt: string;
  lockedBy: OfflinePack["lockedBy"];
}

export interface OfflineState {
  /** Can this browser save at all (https or localhost, service worker, IndexedDB, not switched off)? null while finding out. */
  supported: boolean | null;
  /** Our server answered lately, not just `navigator.onLine`. */
  online: boolean;
  saved: SavedTopic[];
  /** Events not sent yet. */
  waiting: number;
  /** Topics being saved. */
  busy: { id: string; done: number; of: number }[];
  /** The latest successful send that counted something, until dismissed. */
  lastSent: SyncResult | null;
  problem: "full" | "network" | "signed-out" | null;
}

type WithoutStamp<E> = E extends unknown ? Omit<E, "seq" | "at"> : never;
/** What a screen reports; the number and the time are added when it is recorded. */
export type NewOfflineEvent = WithoutStamp<OfflineEvent>;

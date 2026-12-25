import { randomUUID } from "node:crypto";
import type { Question } from "@/lib/content/schema";
import type { OfflineEvent, SyncRequest } from "@/lib/domain/offline/types";

type Unstamped<E> = E extends unknown ? Omit<E, "seq" | "at"> & { at?: string } : never;

/** A device as the server sees it: numbers its events and sends them, as features/offline/device does. */
export function testDevice(owner: string, start = 0) {
  const id = randomUUID();
  let seq = start;
  return {
    id,
    stamp: (events: Unstamped<OfflineEvent>[], at: string): OfflineEvent[] => events.map((event) => ({ at, ...event, seq: ++seq }) as OfflineEvent),
    batch: (events: OfflineEvent[], extra: Partial<SyncRequest> = {}): SyncRequest => ({ owner, device: id, events, ...extra }),
  };
}

/** The given answer to a question, right or wrong, as a device reports it. */
export function given(question: Question, right: boolean) {
  if (question.options) return { opt: right ? question.correctOptionId : question.options.find((o) => o.id !== question.correctOptionId)?.id };
  return { value: right ? String(question.correctValue) : "-987654.5" };
}

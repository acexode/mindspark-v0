import { SYNC_BATCH, type SyncRequest, type SyncResult } from "@/lib/domain/offline/types";
import { transact } from "./db";
import { exclusively } from "./locks";
import { ask, reasonOf, Unreachable, waitFor } from "./net";
import { refresh } from "./refresh";
import { reload, session, switchedOff, type Session } from "./session";
import { getState, setState } from "./state";
import { announce } from "./tabs";
import { settleWorker } from "./worker-setup";

/** After a failure: soon, then less and less often, a little unevenly so a whole class does not ask at once. */
const BACK_OFF_MS = [5_000, 15_000, 60_000, 300_000];
/** Long enough for the next answer, or the end of a practice, to go in the same message. */
const GATHER_MS = 1_500;

type Stop = "done" | "later" | "signed-out" | "off";

let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
let sending: Promise<SyncResult | null> | null = null;

function schedule(ms: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void sendNow();
  }, ms);
}

/** Sends once the student pauses. While there is no connection the next attempt is already planned. */
export function sendSoon(): void {
  if (navigator.onLine && failures === 0) schedule(GATHER_MS);
}

/** The connection may be back: forget the long waits. */
export function sendAgain(): void {
  failures = 0;
  if (getState().waiting > 0) schedule(500);
}

/** Sends everything waiting, in order, from one tab at a time. Null when there was nothing new or it could not be sent. */
export function sendNow(): Promise<SyncResult | null> {
  sending ??= sendAll().finally(() => {
    sending = null;
  });
  return sending;
}

async function sendAll(): Promise<SyncResult | null> {
  const who = await session();
  if (!who) return null;
  try {
    const { total, stop, waitMs } = await exclusively("send", () => drain(who));
    await reload(who.owner);
    announce();
    if (total && total.answers + total.lessons > 0) setState({ lastSent: total });
    failures = stop === "later" ? failures + 1 : 0;
    if (stop === "off") await switchedOff();
    if (stop === "signed-out") setState({ problem: "signed-out" });
    else if (stop === "done" && getState().problem === "signed-out") setState({ problem: null });
    if (stop === "later") schedule(waitMs ?? BACK_OFF_MS[Math.min(failures, BACK_OFF_MS.length) - 1]! * (0.8 + Math.random() * 0.4));
    else if (stop === "done" && getState().waiting > 0) schedule(GATHER_MS); // something was added as we finished
    if (total && getState().waiting === 0 && getState().saved.length === 0) void settleWorker(who.owner);
    if (total && total.opened.length > 0) void refresh(who, true);
    return total;
  } catch (error) {
    console.warn("[offline] sending stopped:", error instanceof Error ? error.message : error);
    return null;
  }
}

function add(total: SyncResult | null, next: SyncResult): SyncResult {
  if (!total) return next;
  return {
    upTo: next.upTo,
    answers: total.answers + next.answers,
    correct: total.correct + next.correct,
    lessons: total.lessons + next.lessons,
    xp: total.xp + next.xp,
    opened: [...total.opened, ...next.opened],
    skipped: total.skipped + next.skipped,
  };
}

/** An event is forgotten only once the server says it has it, or, alone in its message, that it can never take it. */
async function drain(who: Session): Promise<{ total: SyncResult | null; stop: Stop; waitMs?: number }> {
  let total: SyncResult | null = null;
  let size = SYNC_BATCH;
  for (;;) {
    const rows = await transact(["events"], "readonly", ({ events }) => events.all([who.owner], size));
    const first = rows[0];
    if (!first) return { total, stop: "done" };
    const body: SyncRequest = { owner: who.owner, device: who.device, clock: new Date().toISOString(), events: rows.map((row) => row.event) };
    let reply: Response;
    try {
      reply = await ask("/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    } catch (error) {
      if (error instanceof Unreachable) return { total, stop: "later" };
      throw error;
    }
    if (reply.status === 429) return { total, stop: "later", waitMs: waitFor(reply) };
    // Somebody else is signed in, or nobody: it all waits here for its owner.
    if (reply.status === 401 || reply.status === 403 || reply.status === 409) return { total, stop: "signed-out" };
    if (reply.status === 400 || reply.status === 413) {
      if (rows.length === 1) await forget(who, first.seq);
      size = rows.length === 1 ? SYNC_BATCH : Math.floor(rows.length / 2);
      continue;
    }
    if (!reply.ok) return { total, stop: (await reasonOf(reply)) === "off" ? "off" : "later" };
    const result = (await reply.json().catch(() => null)) as SyncResult | null;
    if (!result || typeof result.upTo !== "number" || result.upTo < first.seq) return { total, stop: "later" };
    await forget(who, Math.min(result.upTo, rows[rows.length - 1]!.seq));
    total = add(total, result);
  }
}

const forget = (who: Session, upTo: number): Promise<void> =>
  transact(["events"], "readwrite", ({ events }) => events.remove(IDBKeyRange.bound([who.owner, 0], [who.owner, upTo])));

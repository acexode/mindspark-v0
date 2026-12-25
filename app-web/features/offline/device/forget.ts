import { OWNED_STORES, startingWith, transact } from "./db";
import { sendNow } from "./send";
import { leave, session } from "./session";
import { INITIAL, setState } from "./state";
import { announce } from "./tabs";
import { removeWorker } from "./worker-setup";

/** Leaving must never hang on a poor connection. */
const LAST_SEND_MS = 8_000;

/** Removes one student's saved topics, and with `everything` their unsent answers too. */
async function clear(owner: string, everything: boolean): Promise<number> {
  const unsent = await transact(["meta", "events", ...OWNED_STORES], "readwrite", async (tables) => {
    for (const name of OWNED_STORES) await tables[name].remove(startingWith([owner]));
    if (everything) await tables.events.remove(startingWith([owner]));
    if ((await tables.meta.get("owner")) === owner) await tables.meta.remove("owner");
    return tables.events.count([owner]);
  });
  // Unsent work waits without the worker: it is put back when its student is.
  await removeWorker().catch(() => {});
  announce();
  return unsent;
}

/**
 * Leaving an account on this device: sends what is waiting, then removes the saved topics. Anything that could not be
 * sent stays, out of sight, until the same student is back. Never throws, so it can never stop someone logging out.
 */
export async function forgetDevice(): Promise<{ unsent: number }> {
  try {
    const who = await session();
    if (!who) return { unsent: 0 };
    if (navigator.onLine) await Promise.race([sendNow(), new Promise((resolve) => setTimeout(resolve, LAST_SEND_MS))]);
    leave();
    const unsent = await clear(who.owner, false);
    setState({ ...INITIAL, supported: true });
    return { unsent };
  } catch (error) {
    console.warn("[offline] could not clear this device:", error instanceof Error ? error.message : error);
    return { unsent: 0 };
  }
}

const DELETING = "ms.deleting";

/** Called as an account is about to be deleted. Whether it was is only known on the page that follows. */
export async function aboutToDelete(): Promise<void> {
  const who = await session().catch(() => null);
  try {
    if (who) sessionStorage.setItem(DELETING, who.owner);
  } catch {
    // no storage for this page: the next person's arrival clears the topics instead
  }
}

/** The account is gone, so nothing of it stays here: not the topics, and not answers nobody can receive any more. */
export async function deleted(): Promise<void> {
  const owner = sessionStorage.getItem(DELETING);
  if (!owner) return;
  sessionStorage.removeItem(DELETING);
  leave();
  await clear(owner, true);
}

import { reachable } from "./net";
import { refresh } from "./refresh";
import { sendAgain, sendNow } from "./send";
import { isStudentPage, reload, session } from "./session";
import { getState, setState } from "./state";
import { onOtherTab } from "./tabs";

const CHECK_MS = 30_000;
let listening = false;
let waking: Promise<void> | null = null;

/** Starts everything that happens by itself on a page: finding out, sending, refreshing, noticing the connection. `again`: the page has just changed hands, so a start already under way does not count. */
export function wake(again = false): Promise<void> {
  if (again && waking) return waking.then(() => wake());
  waking ??= start()
    .catch((error: unknown) => console.warn("[offline]", error instanceof Error ? error.message : error))
    .finally(() => {
      waking = null;
    });
  return waking;
}

async function start(): Promise<void> {
  listen();
  if (!navigator.onLine) setState({ online: false });
  // A page the server has just made says it is there. The offline page has to ask.
  else if (!isStudentPage()) void reachable();
  const who = await session();
  if (!who || !navigator.onLine) return;
  if (getState().waiting > 0) await sendNow();
  if (getState().online) await refresh(who);
}

function listen(): void {
  if (listening) return;
  listening = true;
  const back = () => void check();
  window.addEventListener("online", back);
  window.addEventListener("offline", () => setState({ online: false }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && (!getState().online || getState().waiting > 0)) back();
  });
  // The browser's own idea of being online is only about the Wi-Fi, so while we think we are cut off we go on asking.
  setInterval(() => {
    if (document.visibilityState === "visible" && !getState().online && navigator.onLine) back();
  }, CHECK_MS);
  onOtherTab(() => void session().then((who) => who && reload(who.owner)).catch(() => {}));
}

async function check(): Promise<void> {
  if (await reachable()) sendAgain();
}

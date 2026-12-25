import { copyDue } from "@/lib/domain/school-server/copies";
import { lastCopy, makeCopy } from "./make";

/** After the start, so a computer switched on for first lesson serves the class before it does its housekeeping. */
const FIRST_LOOK_MS = 3 * 60_000;
const LOOK_EVERY_MS = 10 * 60_000;
/** A try that failed (a full disk) is not repeated every ten minutes. */
const AFTER_FAILURE_MS = 60 * 60_000;

const key = Symbol.for("mindspark.hub.nightly");
const holder = globalThis as typeof globalThis & { [key]?: true };

/** Makes the night's copy at 2 in the morning, or as soon as the computer is next on. */
export function startNightlyCopies(): void {
  if (holder[key]) return;
  holder[key] = true;
  const look = async () => {
    let again = LOOK_EVERY_MS;
    try {
      if (copyDue((await lastCopy())?.at ?? null, Date.now()) && !(await makeCopy("night")).ok) again = AFTER_FAILURE_MS;
    } catch (error) {
      console.error("[server] could not look at the safety copies:", error instanceof Error ? error.message : String(error));
    }
    setTimeout(() => void look(), again).unref();
  };
  setTimeout(() => void look(), FIRST_LOOK_MS).unref();
}

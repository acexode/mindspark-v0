import "server-only";

/**
 * Where this copy of Mindspark runs: our own servers, a school's computer serving its Wi-Fi, or one student's laptop.
 * Pages and features ask the questions below, never the setting itself.
 */
export type RunMode = "hosted" | "hub" | "desktop";

export function runMode(): RunMode {
  const value = (process.env.MINDSPARK_MODE ?? "hosted").trim().toLowerCase();
  if (value === "" || value === "hosted") return "hosted";
  if (value === "hub" || value === "desktop") return value;
  throw new Error(`MINDSPARK_MODE must be "hosted", "hub" or "desktop", not "${value}".`);
}

/** Saving topics to the device: only where the app is reached over the internet (docs/offline-design.md §1). */
export function savesForOffline(): boolean {
  return runMode() === "hosted";
}

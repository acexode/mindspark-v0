import { readFileSync } from "node:fs";
import path from "node:path";

export interface AppVersion {
  version: string;
  /** The day the Windows package was made. Null when run from the source. */
  built: string | null;
}

let known: AppVersion | null = null;

function read(name: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), name), "utf-8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Which Mindspark this is. The package writes build.json beside the app (scripts/package-windows.ts). */
export function appVersion(): AppVersion {
  if (known) return known;
  const from = read("build.json") ?? read("package.json");
  return (known = { version: typeof from?.version === "string" ? from.version : "unknown", built: typeof from?.built === "string" ? from.built : null });
}

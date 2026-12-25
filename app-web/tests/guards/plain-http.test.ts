import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A school's own server is reached at http://192.168.1.20, where browsers leave out everything they keep for https. Code
 * that uses such a thing without a way round it works on our laptops (localhost counts as safe) and breaks in a school.
 */
const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const file = `${dir}/${name}`;
    return statSync(path.join(ROOT, file)).isDirectory() ? walk(file) : /\.tsx?$/.test(name) && !name.includes(".test.") ? [file] : [];
  });

const files = ["app", "components", "features", "lib/domain", "lib/utils"].flatMap(walk).filter((f) => !f.includes("/server/") && !f.startsWith("app/api/"));

/** What only https and localhost have, and where each may be used because there is something else to fall back on. */
const ONLY_SAFE: Array<[what: RegExp, allowed: RegExp]> = [
  [/randomUUID\(/, /^features\/offline\//],
  [/crypto\.subtle/, /^features\/offline\//],
  [/navigator\.clipboard/, /^lib\/utils\/copy-text\.ts$/],
  // Saving topics to the device is for https only, and says so itself (docs/offline-design.md §1).
  [/navigator\.(serviceWorker|locks|storage)|\bcaches\./, /^features\/offline\/|^components\/layout\/|service-worker/],
  [/navigator\.share\(/, /^features\/school-cards\/components\/send-topics\.tsx$/],
  [/navigator\.(mediaDevices|wakeLock|geolocation|credentials|bluetooth|usb)|showSaveFilePicker|showOpenFilePicker|\bnew AudioWorkletNode|SharedArrayBuffer/, /^$/],
];

describe("pages over plain http", () => {
  it.each(ONLY_SAFE.map(([what, allowed]) => [String(what), what, allowed] as const))("%s is used only where there is a way round it", (_name, what, allowed) => {
    expect(files.filter((f) => !allowed.test(f) && what.test(readFileSync(path.join(ROOT, f), "utf-8")))).toEqual([]);
  });

  it("a form's action never needs https: no cookie is marked Secure by hand", () => {
    expect([...files, ...walk("lib/server"), ...walk("features")].filter((f) => /secure:\s*true/.test(readFileSync(path.join(ROOT, f), "utf-8")))).toEqual([]);
  });
});

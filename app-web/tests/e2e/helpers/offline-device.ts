import path from "node:path";
import type { Page } from "@playwright/test";
import { build } from "esbuild";

/**
 * The real browser side of offline study (features/offline/device), put into a page so a test can use it as a screen
 * does, whatever the screens look like. It shares the page's IndexedDB, caches and worker with the app's own copy.
 */
let bundle: Promise<string> | null = null;

export async function withDevice(page: Page): Promise<void> {
  bundle ??= build({
    stdin: {
      contents: `export * from "./features/offline/device/save"; export * from "./features/offline/device/queue"; export { sendNow } from "./features/offline/device/send"; export { forgetDevice } from "./features/offline/device/forget"; export { getState } from "./features/offline/device/state"; export { session } from "./features/offline/device/session";`,
      resolveDir: process.cwd(),
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "device",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.resolve(process.cwd()) },
  }).then((result) => result.outputFiles[0]!.text);
  await page.addScriptTag({ content: await bundle });
}

type Device = typeof import("@/features/offline/device") & { getState: () => import("@/features/offline/device").OfflineState; session: () => Promise<unknown> };

/** Runs in the page with the device's functions. */
export const onDevice = <A, T>(page: Page, work: (input: { device: Device; given: A }) => Promise<T>, given: A): Promise<T> =>
  page.evaluate(`(${work.toString()})({ device: window.device, given: ${JSON.stringify(given ?? null)} })`) as Promise<T>;

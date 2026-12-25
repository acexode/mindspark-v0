import { savesForOffline } from "@/lib/server/mode";

export const dynamic = "force-dynamic";

/**
 * The offline worker's address (it has been /sw.js since before there was one). The worker itself is
 * public/offline-worker.js; this puts the build in front of it, so every new build is a new worker to the browser and
 * brings its own offline page, and answers with a worker that clears up after itself where offline study is not
 * offered. Browsers ask here on every visit, so that works even when no page of ours does.
 */
const REMOVE = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(
  caches.keys()
    .then((names) => Promise.all(names.filter((name) => /^(ms-|mindspark-v)/.test(name)).map((name) => caches.delete(name))))
    .then(() => self.registration.unregister())
));
`;

const load = (build: string) => `self.MINDSPARK_BUILD = ${JSON.stringify(build)};
importScripts("/offline-worker.js?build=${encodeURIComponent(build)}");
`;

export function GET() {
  // `next dev` changes its files with every save, so a worker that keeps them would be in the way there.
  const offered = savesForOffline() && process.env.NODE_ENV === "production";
  return new Response(offered ? load(process.env.MINDSPARK_BUILD ?? "unknown") : REMOVE, {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache, no-store, must-revalidate" },
  });
}

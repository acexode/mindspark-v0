/** What /sw.js brings where offline study is not offered: a worker that clears up after the real one and then removes itself. */
export const REMOVING_WORKER = `self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("message", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(
  caches.keys()
    .then((names) => Promise.all(names.filter((name) => /^(ms-|mindspark-v)/.test(name)).map((name) => caches.delete(name))))
    .then(() => self.registration.unregister())
));
`;

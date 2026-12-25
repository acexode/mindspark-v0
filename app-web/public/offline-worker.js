/**
 * Mindspark's offline worker (docs/offline-design.md, section 2). /sw.js loads it with the build it belongs to.
 *
 * It keeps two things: the page /offline with the files that page needs, fetched with no cookies, and the pictures of
 * saved topics, which the page itself puts in "ms-pictures". It never keeps a page made for a student or a reply from
 * /api. Saved topics and unsent answers are in IndexedDB (features/offline/device/db.ts): it only reads which topics
 * there are. Requests it has nothing to do with go through untouched.
 *
 * It is here only for a student who has a topic saved or work waiting to be sent. The page puts it in place with the
 * first topic and takes it away after the last (features/offline/device/worker-setup.ts), so nobody else pays for it.
 */
(function () {
  "use strict";

  var SHELL = "ms-shell-" + MINDSPARK_BUILD;
  var PAGE = "/offline";
  var PICTURES = "ms-pictures";
  /** After this long a saved topic is better than a page that may still come. */
  var SLOW_MS = 6000;
  var PICTURE = /\.(svg|png|jpe?g|webp|gif|avif)$/i;

  /* ------------------------------------------------------------ keeping the offline page */

  /**
   * Every file under /_next/static a text names. Next names scripts in three ways: in tags, in the data for the page
   * ("static/chunks/..." with no beginning) and, for fonts, in style sheets.
   */
  function filesIn(text) {
    var found = text.replace(/\\\//g, "/").match(/static\/(?:chunks|css|media)\/[^"'\\\s()<>?#,]+\.(?:js|css|woff2|svg|png|jpe?g|webp|gif|avif)/g) || [];
    return Array.from(new Set(found)).map(function (file) {
      return "/_next/" + decodeURI(file);
    });
  }

  /** `cache: "reload"` for the page only: the other files never change under one name, so the browser's own copy will do. */
  async function get(path, options) {
    var reply = await fetch(path, Object.assign({ credentials: "omit" }, options));
    if (!reply.ok || reply.redirected) throw new Error("could not keep " + path);
    return reply;
  }

  async function inTurn(paths, work) {
    var left = paths.slice();
    async function worker() {
      for (var path = left.shift(); path !== undefined; path = left.shift()) await work(path);
    }
    await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
  }

  /** All of it or nothing: if one file is missing the install fails, and the worker already in place carries on. */
  async function install() {
    await caches.delete(SHELL);
    try {
      var cache = await caches.open(SHELL);
      var page = await get(PAGE, { cache: "reload" });
      var html = await page.clone().text();
      var files = filesIn(html);
      if (files.length === 0) throw new Error("the offline page names no files");
      await inTurn(files, async function (path) {
        await cache.put(path, await get(path));
      });
      var before = await fontsKept();
      if (before.length > 0) await keepFonts(before.some(isDyslexic));
      await cache.put(PAGE, page);
    } catch (error) {
      await caches.delete(SHELL);
      throw error;
    }
  }

  /* -------------------------------------------------------------------------------- fonts */

  var FONT = /\.woff2$/;
  function isDyslexic(path) {
    return /dyslexic/i.test(path);
  }

  /**
   * Fonts no saved topic is written in: Patrick Hand is for handwritten notes, which are not saved, and no lesson or
   * question of ours uses these three of KaTeX's (tests/guards/offline-fonts.test.ts fails if one ever does).
   */
  var NOT_NEEDED = /patrick-hand|KaTeX_(?:Fraktur|Script|SansSerif)/;

  /**
   * A style sheet without the fonts a page in English never asks for: those whose `unicode-range` has no plain letter
   * in it (Vietnamese, extended Latin). The naira sign is in Lexend's extended file only and in no reading font, so
   * without a connection it is the phone's own, as it already is in the text of a lesson. KaTeX's fonts give no range.
   */
  function withoutSpareFonts(css) {
    return css.replace(/@font-face\s*\{[^}]*\}/g, function (face) {
      var range = /unicode-range:([^;}]*)/i.exec(face);
      return NOT_NEEDED.test(face) || (range && !hasLetterA(range[1])) ? "" : face;
    });
  }

  /** "U+0-FF", "U+0000-00FF" and, as the build shortens it, "U+??". */
  function hasLetterA(ranges) {
    return ranges.split(",").some(function (range) {
      var ends = range.trim().replace(/^u\+/i, "").split("-");
      var last = ends[1] || ends[0];
      return parseInt(ends[0].replace(/\?/g, "0"), 16) <= 0x41 && parseInt(last.replace(/\?/g, "F"), 16) >= 0x41;
    });
  }

  /** Fonts any build has kept here. */
  async function fontsKept() {
    var paths = [];
    for (var name of await caches.keys()) {
      if (name.indexOf("ms-shell-") !== 0) continue;
      for (var request of await (await caches.open(name)).keys()) paths.push(new URL(request.url).pathname);
    }
    return paths.filter(function (path) {
      return FONT.test(path);
    });
  }

  /**
   * Fonts, and pictures, that the style sheets name. The dyslexia-friendly font is as big as all the others the page
   * uses, so it is only for a student who has it on.
   */
  async function keepFonts(dyslexic) {
    var cache = await caches.open(SHELL);
    var wanted = new Set();
    for (var request of await cache.keys()) {
      if (!/\.css$/.test(new URL(request.url).pathname)) continue;
      // Named from where the style sheet is: "../media/x.woff2".
      var css = (await (await cache.match(request)).text()).replace(/\.\.\/media\//g, "/_next/static/media/");
      filesIn(withoutSpareFonts(css)).forEach(function (path) {
        if (dyslexic || !isDyslexic(path)) wanted.add(path);
      });
    }
    await inTurn(Array.from(wanted), async function (path) {
      if (!(await cache.match(path))) await cache.put(path, await get(path));
    });
  }

  /* ------------------------------------------------------------------------ when to keep it */

  var keeping = Promise.resolve();
  /** The page asks for this as it saves a topic, and is told whether all of it is here: "kept", "full" or "failed". */
  self.addEventListener("message", function (event) {
    if (!event.data) return;
    // Edge sometimes loses the first request to take over, in "install" below, so the page repeats it.
    if (event.data.type === "take over") return event.waitUntil(self.skipWaiting());
    if (event.data.type !== "keep") return;
    keeping = keeping
      .then(async function () {
        if (!(await offlinePage())) await install();
        await keepFonts(Boolean(event.data.dyslexic));
        return "kept";
      })
      .catch(function (error) {
        return error && error.name === "QuotaExceededError" ? "full" : "failed";
      })
      .then(function (answer) {
        event.ports[0].postMessage(answer);
      });
    event.waitUntil(keeping);
  });

  async function keptByAnyBuild() {
    for (var name of await caches.keys()) {
      if (name.indexOf("ms-shell-") === 0 && (await caches.match(PAGE, { cacheName: name }))) return true;
    }
    return false;
  }

  /**
   * Where one build takes over from another. The new build's page is fetched whole before the old one is touched; the
   * old one goes in "activate". Checked with two real builds and one browser: closed half way through this step, the
   * old copy was still whole and still in use, and the next visit fetched the new one and only then removed the old.
   * With no copy to replace there is nothing to do yet: the page asks ("message" above) when a topic is saved.
   */
  self.addEventListener("install", function (event) {
    event.waitUntil(
      keptByAnyBuild()
        .then(function (kept) {
          return kept ? install() : undefined;
        })
        .then(function () {
          return self.skipWaiting();
        }),
    );
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil(
      caches
        .keys()
        .then(function (names) {
          return Promise.all(
            names
              .filter(function (name) {
                // Earlier builds, and the worker from before this one ("mindspark-v1", "mindspark-v2").
                return (name.indexOf("ms-shell-") === 0 && name !== SHELL) || name.indexOf("mindspark-v") === 0;
              })
              .map(function (name) {
                return caches.delete(name);
              }),
          );
        })
        .then(function () {
          return self.clients.claim();
        }),
    );
  });

  /* ------------------------------------------------------------------- is this topic saved */

  /** Opens what the page made. If it made nothing yet, nothing is made here either. */
  function openSaved() {
    return new Promise(function (resolve, reject) {
      var request = indexedDB.open("mindspark-offline");
      request.onupgradeneeded = function () {
        request.transaction.abort();
      };
      request.onerror = function () {
        reject(request.error);
      };
      request.onsuccess = function () {
        resolve(request.result);
      };
    });
  }

  function result(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        reject(request.error);
      };
    });
  }

  /** Whether the address is a lesson, practice, revision card or topic page of a topic the student here has saved. */
  async function isSaved(pathname) {
    var match = /^\/(?:learn|practice|revise|library)\/([^/]+)\/([^/]+)(?:\/[^/]+)?\/?$/.exec(pathname);
    if (!match) return false;
    try {
      var db = await openSaved();
      try {
        var tx = db.transaction(["meta", "topics"], "readonly");
        var found = await Promise.all([result(tx.objectStore("meta").get("owner")), result(tx.objectStore("topics").getAll())]);
        return found[1].some(function (row) {
          return row.owner === found[0] && row.subject.slug === match[1] && row.topic.slug === match[2];
        });
      } finally {
        db.close();
      }
    } catch {
      return false;
    }
  }

  /* --------------------------------------------------------------------------- answering */

  // By name through `caches.match`, which, unlike `open`, does not make a cache that is not there.
  function offlinePage() {
    return caches.match(PAGE, { cacheName: SHELL });
  }

  function after(ms, value) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve(value);
      }, ms);
    });
  }

  /** Addresses found slow a moment ago, so that asking again does not wait all over again. */
  var slow = new Map();
  function foundSlow(pathname) {
    return Date.now() - (slow.get(pathname) || 0) < 15000;
  }

  /** The network first, always. Without it, the offline page at the same address, which fills itself. */
  async function page(request) {
    var pathname = new URL(request.url).pathname;
    var fromNetwork = fetch(request).then(
      function (reply) {
        // A proxy answering for a server that is not there.
        return reply.status === 502 || reply.status === 503 || reply.status === 504 ? { gone: reply } : { reply: reply };
      },
      function (error) {
        return { error: error };
      },
    );
    var first = await Promise.race([fromNetwork, after(foundSlow(pathname) ? 0 : SLOW_MS, null)]);
    if (!first) {
      var instead = (await isSaved(pathname)) && (await offlinePage());
      if (instead) return instead;
      first = await fromNetwork;
    }
    if (first.reply) return first.reply;
    var kept = await offlinePage();
    return kept || first.gone || Response.error();
  }

  /**
   * Moving between pages inside the app asks for data, not a page. Without a connection Next then opens the address as a
   * page, which comes to `page` above. When it is only very slow and the topic is saved, we make it do the same.
   */
  async function movingOn(request) {
    var pathname = new URL(request.url).pathname;
    var fromNetwork = fetch(request);
    fromNetwork.catch(function () {});
    var first = await Promise.race([fromNetwork, after(SLOW_MS, null)]);
    if (first) return first;
    if ((await isSaved(pathname)) && (await offlinePage())) {
      slow.set(pathname, Date.now());
      return Response.error();
    }
    return fromNetwork;
  }

  async function kept(request, cacheName) {
    return (await caches.match(new URL(request.url).pathname, { cacheName: cacheName })) || fetch(request);
  }

  self.addEventListener("fetch", function (event) {
    var request = event.request;
    if (request.method !== "GET") return;
    var url = new URL(request.url);
    if (url.origin !== self.location.origin || url.pathname.indexOf("/api/") === 0) return;
    if (request.mode === "navigate") return event.respondWith(page(request));
    if (url.pathname.indexOf("/_next/static/") === 0) return event.respondWith(kept(request, SHELL));
    if (PICTURE.test(url.pathname) && request.destination === "image") return event.respondWith(kept(request, PICTURES));
    if (request.headers.get("rsc") === "1" && !request.headers.has("next-router-prefetch")) return event.respondWith(movingOn(request));
  });
})();

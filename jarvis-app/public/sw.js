// App-shell service worker v4: a deploy is live on the NEXT open, not the one
// after it.
//
// History: v1 cached HTML but not its hashed bundles, so a deploy could leave
// cached HTML pointing at assets that no longer existed (black screen). v2
// overcorrected to network-everything, which made every reopen a full reload.
// v3 used stale-while-revalidate for HTML, which paints instantly but applies
// a deploy one open LATE: the user had to close and reopen twice to see a
// change, and a correctly shipped feature looked broken for an hour.
//
// v4:
//   - /assets/* bundles are IMMUTABLE (content-hashed filenames): cache-first,
//     forever. A filename can never point at different bytes, so this is the
//     safest possible caching.
//   - HTML navigations: network-first with a 2.5s timeout, cache as fallback.
//     Online, you always get the current app. Offline or on a bad connection,
//     you get the last good HTML, and because every bundle it references is
//     itself cached, the pair always works: the v1 poison cannot recur.
//   - Old caches are purged on activate; the asset cache is trimmed so it
//     holds roughly the last couple of deploys.
// v5 (assets only): the asset handler used to cache any res.ok response,
// and a host that answers a MISSING /assets/ file with the SPA's index.html
// (200, text/html) would poison that chunk's cache entry -- cache-first
// forever meant the tab it belonged to could never load again without
// clearing site data. The handler now refuses to cache HTML under an asset
// URL, and the cache name bump purges any entry the old handler poisoned.
// v6 (2026-10-18, issue 110): THE VERSION CHECK IS NEVER ANSWERED FROM A CACHE.
// shared/buildCheck.ts asks "which bundle is deployed?" by fetching
// /index.html, a plain fetch and not a navigation, so it fell to the last
// handler below: cache-first with a background refresh. Measured on this worker
// with a deploy landing between two checks: the first check answered with the
// PREVIOUS deploy's HTML (same bundle as the running page, so "not stale") and
// only the second saw the new one. Every foreground resume of the home-screen
// app was one step behind, which is how a merged fix can sit invisible on a
// phone until a cold launch. /index.html and /version.json (the Settings >
// Advanced readout reads it) now pass straight through to the network; the
// stable cache is renamed so the old stale /index.html entry is purged.
// v7 (2 January 2027, fine:81): AN ANSWER FROM THE APP'S OWN SERVER IS NEVER ANSWERED FROM A CACHE. Every GET under /api/ fell to the
// last handler below, cache-first with a background refresh, the same fault v6 mended for the version check. Measured on this worker
// with the guest's booking page (tools/speech/buildersG.mjs): a guest told "Someone just took that time" asked for the open times again
// and was handed the PREVIOUS answer, the taken time still on it. The same was true of an owner's list of bookings, and the cache is
// keyed by address alone, so one account's answer could be the next account's first one on a shared phone. /api/ now passes straight
// through to the network; the stable cache is renamed so every answer the old handler kept is purged on activate.
const HTML_CACHE = "jarvis-html-v4";
const ASSET_CACHE = "jarvis-assets-v5";
const STABLE_CACHE = "jarvis-shell-v7";
// The last alert he tapped, for the app to pick up (see notificationclick, below). Kept through an activate: a tap may be what woke this worker.
const TAP_CACHE = "jarvis-tap-v1";
const TAP_KEY = "/__tapped";
// What a locked screen may say (fine:52): the page leaves his one switch here, because a worker cannot read the page's own storage.
const RULES_CACHE = "haigen-rules-v1";
const RULES_KEY = "/__alert-rules";
const KEEP = [HTML_CACHE, ASSET_CACHE, STABLE_CACHE, TAP_CACHE, RULES_CACHE];
const STABLE = ["/manifest.webmanifest", "/haigen-icon-192.png", "/haigen-icon-512.png"];
const ASSET_LIMIT = 480; // ~3 deploys of bundles (one is about 150 files; at 60 a deploy evicted its own pages); trimmed oldest-first

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STABLE_CACHE).then((c) => c.addAll(STABLE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trimAssets() {
  const c = await caches.open(ASSET_CACHE);
  const keys = await c.keys();
  if (keys.length <= ASSET_LIMIT) return;
  // Cache API keys come back in insertion order; drop the oldest first.
  for (const k of keys.slice(0, keys.length - ASSET_LIMIT)) await c.delete(k);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // leave Supabase + others alone
  // The two files that say which build is deployed are never served from a cache (v6, above).
  if (url.pathname === "/index.html" || url.pathname === "/version.json") return;
  // What the app's own server says is never served from a cache (v7, above): a booking, a list, a status is only true as of now.
  if (url.pathname.startsWith("/api/")) return;

  // HTML navigations: NETWORK FIRST, with the cache as a fast fallback.
  //
  // This used to be cached-first with a background revalidate, which meant a
  // deploy only appeared on the SECOND open ("close it, open it, close it,
  // open it"). That is an unacceptable thing to ask a user to do, and it cost
  // a whole debugging session where a shipped fix looked like it had not
  // shipped. Now: try the network for up to 2.5s, and only fall back to the
  // last good HTML if the network is slow or gone. Online, a deploy is live
  // the very next time the app opens.
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const cache = await caches.open(HTML_CACHE);
      // no-store: this must reach the server, never the HTTP cache, or a
      // deploy could sit unseen behind a cached 200.
      const net = fetch(req.url, { cache: "no-store" }).then(async (res) => {
        if (res && res.ok) await cache.put("/index-shell", res.clone());
        return res;
      }).catch(() => null);
      const timeout = new Promise((r) => setTimeout(() => r(null), 2500));
      const fresh = await Promise.race([net, timeout]);
      if (fresh) return fresh;
      const hit = await cache.match("/index-shell");
      if (hit) {
        e.waitUntil(net); // keep the slow response for next time
        return hit;
      }
      const late = await net;
      if (late) return late;
      return new Response(
        "<!doctype html><meta charset=utf-8><title>Offline</title><body style='background:#000;color:#fff;font-family:-apple-system,sans-serif;padding:2rem'>You're offline. Reconnect and reopen HAiGEN.</body>",
        { headers: { "Content-Type": "text/html" } },
      );
    })());
    return;
  }

  // Immutable hashed bundles: cache-first, populate on first fetch.
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      // Only cache what is actually a bundle. An SPA-fallback index.html
      // served for a missing chunk is a 200 too, and caching IT under the
      // chunk's URL would poison this cache-first entry forever (see v5).
      const type = (res && res.headers.get("content-type")) || "";
      if (res && res.ok && !type.includes("text/html")) {
        await cache.put(req, res.clone());
        e.waitUntil(trimAssets());
      }
      return res;
    })());
    return;
  }

  // Stable icons/manifest: cache-first with background refresh.
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(STABLE_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});

// ---- Web push (2026-09-20, Dave's go through Clemenza) ----------------------
//
// A push that arrives and shows nothing is the quietest failure there is, and
// iOS makes it worse: after a few silent pushes it revokes the subscription.
// So EVERY push shows a notification. A payload the server built (see
// pushService.sendToAll in the backend: title, body, tag, url, icon, badge,
// actions) is shown as sent; a payload that cannot be parsed still shows a
// generic HAiGEN alert rather than being dropped.
self.addEventListener("push", (e) => {
  let data = null;
  try { data = e.data ? e.data.json() : null; } catch (_) { data = null; }
  const str = (v, fallback) => (typeof v === "string" && v ? v : fallback);
  const title = str(data && data.title, "HAiGEN");
  const body = data ? str(data.body, "") : "You have a new alert";
  const opts = {
    body,
    tag: str(data && data.tag, "jarvis"),
    icon: str(data && data.icon, "/haigen-icon-192.png"),
    badge: str(data && data.badge, "/haigen-icon-192.png"),
    data: { url: str(data && data.url, "/"), ping: str(data && data.ping, ""), k: str(data && data.k, "") },
    actions: Array.isArray(data && data.actions) ? data.actions : [],
  };
  // The receipt (24 December 2026, "The ping system has to be flawless"): once the alert is on the screen this phone says so, and the server
  // stamps the time. A push service saying yes is only "sent"; this is arrival. It never holds up or replaces the alert itself.
  //
  // WHAT A LOCKED SCREEN MAY SAY (his pick, fine:52, "Generic lock screen text"; 29 December 2026). The alerts this phone schedules for
  // itself have kept to it since 22 December; a ping the server sends carried an assistant's name and the message's own words whatever he
  // had chosen. Unless he has turned on names and titles for a locked screen (Needs You, When It Interrupts You), the words are swapped
  // here for ones that say what kind of thing it is and nothing of his. The alert is ALWAYS shown, with the same tag and the same place
  // to land: a switch that cannot be read is read as private, and nothing in here can stop the alert.
  e.waitUntil(mayNameThings().then((named) => {
    const say = named ? { title, body } : plainWords(title, body, opts.tag);
    return self.registration.showNotification(say.title, Object.assign({}, opts, { body: say.body }));
  }).then(() => receipt(opts.data, false)));
});

function mayNameThings() {
  try {
    return caches.open(RULES_CACHE).then((c) => c.match(RULES_KEY)).then((r) => (r ? r.json() : null))
      .then((j) => !!(j && j.details === true)).catch(() => false);
  } catch (_) { return Promise.resolve(false); }
}

/** The words for a locked screen. The server's own title for a question, a request or trouble already says only the kind, and its
 *  words for trouble and for the test alert are fixed ones, none of his; a message's title is who sent it and its body is what they said. */
function plainWords(title, body, tag) {
  const kind = String(tag || "").split(":")[0];
  const open = "Open HAiGEN to See It";
  // 0114: the morning report's alert is fixed words and counts ("3 Changes"), none of his.
  if (kind === "trouble" || kind === "test" || kind === "digest") return { title, body };
  // A moment (0112) is the same: its title is the kind ("A Question Is Due Soon") and the server holds no word of his to send.
  if (kind === "question" || kind === "request" || kind === "moment") return { title, body: open };
  if (kind === "message") return { title: "New Message", body: open };
  return { title: "HAiGEN", body: body ? open : "" };
}

function receipt(d, opened) {
  if (!d || !d.ping || !d.k) return Promise.resolve();
  return fetch("/api/agent?got=" + encodeURIComponent(d.ping) + "&k=" + encodeURIComponent(d.k) + (opened ? "&o=1" : ""), { method: "POST", keepalive: true }).catch(() => undefined);
}

// A tap lands somewhere: the open app, told where to go, or a new window at
// the url the payload named. Never nowhere.
//
// AND IT LANDS ON THE EXACT THING (27 December 2026, line 27 of his list). The url a ping carries names what it is about by id
// (src/push/pingTarget.ts: the message, the question, the request, the flag), and it reaches the app three ways, because no one of them
// holds on every phone: the message to a window that is open; the address of a window opened new; and a note of the tap left where the
// app looks when it starts and when it comes back to the front (an installed iPhone app has been seen to open at its start page whatever
// address it was handed, and a window asleep in the background may hear nothing). The note is an address and a time, never a word, and
// the app reads it once and deletes it.
function keepTap(url, at) {
  return caches.open(TAP_CACHE)
    .then((c) => c.put(TAP_KEY, new Response(JSON.stringify({ url, at }), { headers: { "Content-Type": "application/json" } })))
    .catch(() => undefined);
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  const at = Date.now();
  e.waitUntil(receipt(e.notification.data, true));
  e.waitUntil(keepTap(url, at));
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.postMessage({ type: "jarvis:open", url, at });
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

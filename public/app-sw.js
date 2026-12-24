// Offline support for the installed app only (Play Store / Capacitor WebView, installed PWA): the app opens and shows
// its last saved screens and data without internet. The website keeps public/sw.js (offline page only), user's choice
// 2026-12-24. ServiceWorkerRegister picks the file.
// - Pages: network first, so data and deploys stay fresh; on no network or a slow one (> NAV_TIMEOUT_MS) the last copy
//   of that page is shown, then /offline.html. Pages carry no per-user data (screens fetch their own), so a cached
//   page is the same for every account.
// - /_next/static/*: file names change on every deploy, so cache first is always correct.
// - Images (logo, illustrations): the saved copy at once, refreshed in the background.
// - A few GET APIs (account, phones, wallet, IMEI results): network first, the last answer when offline.
//   The account ones are dropped on logout (CLEAR_USER_DATA message).
const VERSION = "v2";
const PAGES = `imego-pages-${VERSION}`;
const STATIC = `imego-static-${VERSION}`;
const DATA = `imego-data-${VERSION}`;
const KEEP = [PAGES, STATIC, DATA];
const OFFLINE_URL = "/offline.html";
const NAV_TIMEOUT_MS = 3500;
const STATIC_MAX = 400;

// Opened while online once, so they also open offline before being visited.
const SHELL = ["/", "/check", "/history", "/profile", "/my-phones", "/wallet", "/settings", "/found", "/lost", "/notifications"];
const DATA_APIS = ["/api/auth/me", "/api/my-phones", "/api/wallet", "/api/my-installments", "/api/imei/check", "/api/device-photo"];
// Separate apps or private areas on this origin: never cached.
const SKIP_PAGES = ["/mdm", "/admin", "/api"];

const ASSET_RE = /\/_next\/static\/[^"'\s)\\]+|(?<=(?:src|href)=")\/[^"]+\.(?:png|svg|webp|jpg|ico)(?=")/g;

async function precacheShell() {
  const pages = await caches.open(PAGES);
  const assets = new Set();
  await Promise.allSettled(
    SHELL.map(async (path) => {
      const res = await fetch(path, { credentials: "same-origin" });
      if (!res.ok || res.redirected) return;
      const html = await res.clone().text();
      for (const m of html.matchAll(ASSET_RE)) assets.add(m[0]);
      await pages.put(path, res);
    }),
  );
  const staticCache = await caches.open(STATIC);
  await Promise.allSettled([...assets].map((url) => staticCache.add(url)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await (await caches.open(PAGES)).add(new Request(OFFLINE_URL, { cache: "reload" }));
      await precacheShell();
    })(),
  );
  self.skipWaiting();
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)));
      await trim(STATIC, STATIC_MAX);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "CLEAR_USER_DATA") event.waitUntil(caches.delete(DATA));
});

const cacheable = (res) => res && res.ok && res.type === "basic" && !res.redirected;

async function navigate(event) {
  const { request } = event;
  const url = new URL(request.url);
  const key = url.pathname; // one copy per page, whatever the query string
  const cache = await caches.open(PAGES);
  const network = (async () => {
    const res = (await event.preloadResponse) || (await fetch(request));
    if (cacheable(res)) await cache.put(key, res.clone());
    return res;
  })();
  event.waitUntil(network.catch(() => undefined));
  const cached = await cache.match(key);
  try {
    if (!cached) return await network;
    // Slow network: show the saved page now; the fresh one is stored for next time.
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
    return (await Promise.race([network, timeout])) || cached;
  } catch {
    return cached || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function staticFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) await cache.put(request, res.clone());
  return res;
}

async function dataNetworkFirst(event) {
  const { request } = event;
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(request);
    if (cacheable(res)) event.waitUntil(cache.put(request, res.clone()));
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (SKIP_PAGES.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return;
    event.respondWith(navigate(event));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staticFirst(request));
    return;
  }
  if (DATA_APIS.some((p) => url.pathname === p)) {
    event.respondWith(dataNetworkFirst(event));
    return;
  }
  // Logos, illustrations, icons: saved copy at once, refreshed in the background (their names do not change).
  if (request.destination === "image" && !url.pathname.startsWith("/api/")) {
    event.respondWith(imageStaleWhileRevalidate(event));
  }
});

async function imageStaleWhileRevalidate(event) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request).then(async (res) => {
    if (cacheable(res)) await cache.put(event.request, res.clone());
    return res;
  });
  if (hit) {
    event.waitUntil(fresh.catch(() => undefined));
    return hit;
  }
  return fresh;
}

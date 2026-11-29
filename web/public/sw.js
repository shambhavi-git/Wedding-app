/*
 * Service worker: keeps the app opening with no signal at the venue.
 *  - App code and fonts (/_next/static): cache-first (file names change on deploy).
 *  - Pages: network-first, falling back to the last copy.
 *  - Photos: cached by file (not by the short-lived signature), so the gallery
 *    already seen stays visible offline.
 * API data is cached by the app itself (localStorage), not here.
 */
const VERSION = "v1";
const STATIC = `jh-static-${VERSION}`;
const PAGES = `jh-pages-${VERSION}`;
const PHOTOS = `jh-photos-${VERSION}`;
const MAX_PHOTOS = 600;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (![STATIC, PAGES, PHOTOS].includes(k)) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

function photoKey(url) {
  // Supabase signed URL: /storage/v1/object/sign/media/<key>?token=...
  const m = url.pathname.match(/\/storage\/v1\/object\/sign\/media\/(.+)$/);
  if (m) return new Request(`${url.origin}/__photo/${m[1]}`);
  if (url.pathname === "/api/local-storage/file") return new Request(`${url.origin}/__photo/${url.searchParams.get("key")}`);
  return null;
}

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  const pk = photoKey(url);
  if (pk && !url.searchParams.has("download")) {
    event.respondWith(
      (async () => {
        const c = await caches.open(PHOTOS);
        const hit = await c.match(pk);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) {
          await c.put(pk, res.clone());
          trim(PHOTOS, MAX_PHOTOS);
        }
        return res;
      })(),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icon") || url.pathname === "/pdf.worker.min.mjs") {
    event.respondWith(
      (async () => {
        const c = await caches.open(STATIC);
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const c = await caches.open(PAGES);
        try {
          const res = await fetch(req);
          if (res.ok) c.put(req, res.clone());
          return res;
        } catch {
          const hit = (await c.match(req)) ?? (await c.match(url.pathname.split("/").slice(0, 3).join("/")));
          return hit ?? new Response("<h1>No signal</h1><p>Open the app again when you have a connection.</p>", { headers: { "content-type": "text/html" } });
        }
      })(),
    );
  }
});

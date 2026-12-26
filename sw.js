/**
 * SiKontrakan V2 - Service Worker Ringan
 * Menyediakan cache dasar untuk aset statis same-origin
 * serta aman jika dibuka di luar protokol http/https.
 */

const CACHE_NAME = "sikontrakan-v2-static-v1";

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./admin.html",
  "./manifest.json",
  "./shared/db.js",
  "./user/styles.css",
  "./user/app.js",
  "./admin/styles.css",
  "./admin/app.js"
];

function isSupportedProtocol(rawUrl) {
  try {
    const parsed = new URL(rawUrl, self.location.href);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (err) {
    return false;
  }
}

function isSameOrigin(rawUrl) {
  try {
    const parsed = new URL(rawUrl, self.location.href);
    return parsed.origin === self.location.origin;
  } catch (err) {
    return false;
  }
}

self.addEventListener("install", (event) => {
  if (!self.location || !isSupportedProtocol(self.location.href)) {
    return;
  }

  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        // Menggunakan allSettled agar instalasi SW tetap berhasil saat pengembangan bertahap
        // meskipun sebagian file di PRECACHE_ASSETS belum selesai dibuat.
        Promise.allSettled(
          PRECACHE_ASSETS.map((assetUrl) =>
            cache.add(assetUrl).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  if (!self.location || !isSupportedProtocol(self.location.href)) {
    return;
  }

  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
      .catch(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Abaikan request non-GET, protokol non-http/https, dan origin eksternal (mis. API Supabase/WA).
  if (
    !request ||
    request.method !== "GET" ||
    !isSupportedProtocol(request.url) ||
    !isSameOrigin(request.url)
  ) {
    return;
  }

  const acceptHeader = request.headers.get("accept") || "";
  const isNavigation =
    request.mode === "navigate" || acceptHeader.includes("text/html");

  if (isNavigation) {
    // Strategi Network-First untuk dokumen HTML agar pembaruan cepat tampil,
    // namun tetap bisa dibuka dari cache saat koneksi terputus.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const responseClone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseClone))
              .catch(() => null);
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.url.includes("admin.html")) {
              return caches.match("./admin.html");
            }
            return caches.match("./index.html");
          })
        )
    );
    return;
  }

  // Strategi Cache-First dengan pembaruan latar belakang untuk CSS/JS/manifest.
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === "basic"
          ) {
            const responseClone = networkResponse.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseClone))
              .catch(() => null);
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});
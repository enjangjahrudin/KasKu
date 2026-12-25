const CACHE_NAME = "kasku-shell-v1";
const SHELL_ASSETS = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Jangan pernah cache API finansial maupun halaman publik invoice
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/p/inv/")) {
    return;
  }

  // Aset statis Next.js & ikon: Stale-While-Revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Navigasi halaman: Network-First agar data selalu mutakhir
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        return (
          (await caches.match(request)) ||
          new Response(
            `<!doctype html><html lang="id"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Offline — Kasku</title><style>body{font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;padding:24px;text-align:center}.card{max-width:360px;background:#fff;padding:28px;border-radius:16px;box-shadow:0 4px 24px rgba(15,23,42,.06)}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#475569;margin:0 0 20px}button{background:#0f766e;color:#fff;border:0;padding:10px 18px;border-radius:10px;font-weight:600;cursor:pointer}</style></head><body><div class="card"><h1>Sedang Offline</h1><p>Koneksi internet terputus. Data keuangan tidak ditampilkan agar saldo tetap akurat. Silakan coba muat ulang.</p><button onclick="location.reload()">Muat Ulang</button></div></body></html>`,
            { headers: { "Content-Type": "text/html; charset=utf-8" } }
          )
        );
      })
    );
  }
});

const CACHE_NAME = "depurador-lopd-v7";
// Ficheros con hash o estables: se sirven desde caché (cache-first)
const IMMUTABLE_PREFIXES = ["/assets/", "/vendor/", "/icons/", "/models/", "/fonts/"];
const APP_ASSETS = [
  "./",
  "./index.html"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(APP_ASSETS.map((asset) => cache.add(asset).catch(() => null)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  // Solo gestionamos nuestro dominio (la app no usa recursos externos)
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (IMMUTABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // index.html, manifest, etc.: red primero para que cada despliegue llegue a los usuarios
  event.respondWith(networkFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  await storeIfOk(request, response);
  return response;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    await storeIfOk(request, response);
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) {
      return cached;
    }
    // Sin conexión: cualquier navegación abre la app cacheada
    if (request.mode === "navigate") {
      const shell = await caches.match("./index.html");
      if (shell) {
        return shell;
      }
    }
    throw error;
  }
}

async function storeIfOk(request, response) {
  if (response.ok && response.type === "basic") {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
}

// GalleryCraft lightweight Service Worker (Phase 4 — Offline Thumbnail Cache)
// Caches viewed gallery thumbnails only; never intercepts API mutations or full-res downloads.

const THUMB_CACHE = 'gallerycraft-thumbs-v1';
const MAX_CACHED_THUMBS = 200;

function isCacheableThumbnail(url) {
  if (url.origin === self.location.origin && url.pathname.startsWith('/demo/')) {
    return true;
  }
  if (url.hostname === 'lh3.googleusercontent.com') {
    return true;
  }
  if (url.hostname === 'drive.google.com' && url.pathname === '/thumbnail') {
    return true;
  }
  return false;
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_CACHED_THUMBS) return;
  const excess = keys.length - MAX_CACHED_THUMBS;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith('gallerycraft-thumbs-') && name !== THUMB_CACHE)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (!isCacheableThumbnail(url)) return;

  event.respondWith(
    caches.open(THUMB_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') {
        cache.put(request, response.clone()).then(() => trimCache(cache));
      }
      return response;
    })
  );
});

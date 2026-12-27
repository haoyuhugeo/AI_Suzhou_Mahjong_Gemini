/* 苏州麻将 v2.6 Service Worker：HTML 网络优先 + 雪碧音长缓存 */
const PAGE_CACHE = 'suzhou-mj-page-v2.6';
const AUDIO_CACHE = 'suzhou-mj-audio-v1';
const VALID_CACHES = new Set([PAGE_CACHE, AUDIO_CACHE]);

function isAudioSpriteRequest(url) {
  return /\/audio\/(?:sprites\.json|p[0-3]\.mp3)$/.test(url.pathname);
}

function isHtmlNavigationRequest(req, url) {
  if (req.mode === 'navigate') return true;
  if (url.pathname.endsWith('/') || /\.html?$/i.test(url.pathname)) return true;
  const accept = req.headers.get('accept') || '';
  return accept.includes('text/html');
}

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => !VALID_CACHES.has(k)).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // 1) 雪碧音资源（./audio/sprites.json 与 ./audio/p0~p3.mp3）：Cache-First 长缓存
  if (isAudioSpriteRequest(url)) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(cache =>
        cache.match(req).then(cached => {
          if (cached) return cached;
          return fetch(req).then(res => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
        })
      )
    );
    return;
  }

  // 2) index.html 与 HTML 导航请求：Network-First（有网立见新版，断网回退缓存）
  if (isHtmlNavigationRequest(req, url)) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.open(PAGE_CACHE).then(cache =>
            cache.match(req).then(hit => hit || cache.match('./index.html') || cache.match('./'))
          )
        )
    );
  }
});

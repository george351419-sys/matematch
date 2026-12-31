/* 合笺 MateMatch · Service Worker
 * 由 scripts/build-pwa.mjs 在构建时注入版本号与预缓存清单，请勿手改 dist/sw.js。
 * 只缓存应用外壳（HTML、打包后的 JS/CSS、图标、manifest）与字体；
 * 所有 POST（AI 解读）与跨域接口请求一律直连，不写入任何缓存。
 */
const VERSION = '5adfe41473';
const PRECACHE = [
  "./assets/index-BrZ2clcR.css",
  "./assets/index-Zo68XWNZ.js",
  "./assets/service-DV2t_Fmw.js",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./",
  "./manifest.webmanifest",
  "./mark.svg"
];
const CACHE = `matematch-${VERSION}`;
const FONT_CACHE = 'matematch-fonts';

const abs = (path) => new URL(path, self.location.href).href;
const scopeUrl = new URL('./', self.location.href);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (path) => {
      try {
        await cache.add(new Request(abs(path), {cache: 'reload'}));
      } catch (error) {
        // 单个资源失败不阻断安装，运行时还会再取
      }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('matematch-') && key !== CACHE && key !== FONT_CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isFontHost(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== scopeUrl.origin) {
    if (isFontHost(url)) event.respondWith(staleWhileRevalidate(request));
    return;
  }
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigation(request));
    return;
  }
  event.respondWith(asset(request));
});

async function navigation(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(scopeUrl.href, {ignoreSearch: true});
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(scopeUrl.href, response.clone());
      return response;
    })
    .catch(() => null);

  if (cached) return cached;
  const fresh = await network;
  return fresh || new Response('离线状态，且本机尚未缓存页面。请联网后再打开一次。', {
    status: 503,
    headers: {'Content-Type': 'text/plain; charset=utf-8'},
  });
}

async function asset(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, {ignoreSearch: true});
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') cache.put(request, response.clone());
    return response;
  } catch (error) {
    return new Response('', {status: 504, statusText: 'Offline'});
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (hit) return hit;
  const fresh = await network;
  return fresh || new Response('', {status: 504, statusText: 'Offline'});
}

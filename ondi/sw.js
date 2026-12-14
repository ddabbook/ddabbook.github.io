/* 온디 서비스 워커
   한 번 연 뒤에는 인터넷이 없어도 연습 화면을 열 수 있도록 앱 파일만 이 기기에 캐시합니다.
   연습 기록과 입력 내용은 캐시하지 않고 브라우저 저장소(localStorage)에만 남습니다. */
const CACHE_NAME = 'ondi-app-v26-1';
const ROOT = new URL('./', self.location).href;
const CORE_FILES = ['', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']
  .map(path => new URL(path, ROOT).href);
const INDEX = new URL('index.html', ROOT).href;
const SCOPE = new URL('./', self.registration ? self.registration.scope : ROOT).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(CORE_FILES.map(async url => {
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response && response.ok) await cache.put(url, response.clone());
      } catch (error) {
        /* 한 파일을 받지 못해도 설치는 계속합니다. 다음 접속에서 다시 시도합니다. */
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function fromCacheOrNetwork(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) {
    fetch(request).then(response => {
      if (response && response.ok) cache.put(request, response.clone());
    }).catch(() => {});
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok && response.type === 'basic') cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const copy = response.clone();
          await cache.put(INDEX, copy.clone());
          await cache.put(request, copy);
        }
        return response;
      } catch (error) {
        return (await cache.match(request, { ignoreSearch: true })) || (await cache.match(INDEX)) || Response.error();
      }
    })());
    return;
  }

  event.respondWith(fromCacheOrNetwork(request).catch(() => Response.error()));
});

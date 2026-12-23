// 오프라인에서도 앱이 열리게, 앱이 평소에 받는 파일을 받는 김에 보관합니다(따로 더 받지 않음).
// 새로 연 화면은 새 파일만(LOAD), 연결이 없거나 느리면 지난번에 끝까지 열린 한 벌만(SAVED) 씁니다.
// 둘을 섞지 않아 새 HTML 에 옛 JS 가 붙지 않습니다. vendor/ 의 파일을 바꿀 때는 SAVED 이름을 올리세요.
const SAVED = 'egypt-trip-v5';
const LOAD = 'egypt-trip-v5-load';
const SCOPE = self.registration.scope;
const INDEX = new URL('./index.html', SCOPE).href;
const SLOW = new URL('./__slow', SCOPE).href; // 방금 새 파일을 받다 실패한 시각. 바로 다시 열면 보관한 한 벌을 씁니다.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const old = (await caches.keys()).filter((key) => /^egypt-(wallet|trip)-/.test(key) && key !== SAVED && key !== LOAD);
  await Promise.all(old.map((key) => caches.delete(key)));
  // 브라우저가 기억한 예전 화면이 떠 있으면 새 화면으로 한 번 넘깁니다. 끝나기를 기다리면 서로 멈추므로 기다리지 않습니다.
  if (old.length) for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url).catch(() => {});
})()));

// 새로 여는 중인지. 앞선 화면이 받던 파일이 LOAD 를 다시 만들 수 있어, 캐시가 있는지가 아니라 HTML 이 들어 있는지로 봅니다.
const loading = async () => Boolean(await (await caches.open(LOAD)).match(INDEX));
const within = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('느림')), ms))]);

async function openPage() {
  const saved = await caches.open(SAVED);
  const old = await saved.match(INDEX);
  const slow = await saved.match(SLOW);
  if (slow) await saved.delete(SLOW);
  if (!old || !slow || Date.now() - Number(await slow.text()) > 60000) {
    const request = fetch(SCOPE, { cache: 'no-cache' });
    try {
      const response = await (old ? within(request, 3000) : request);
      if (response.ok) {
        await caches.delete(LOAD);
        await (await caches.open(LOAD)).put(INDEX, response.clone());
        return response;
      }
      if (!old) return response;
    } catch (error) { if (!old) throw error; }
  }
  await caches.delete(LOAD);
  return old;
}

async function openFile(request, url) {
  const saved = await caches.open(SAVED);
  const fresh = await loading();
  if (!fresh) {
    const old = await saved.match(url);
    if (old) return old;
  }
  const canFallBack = fresh && await saved.match(INDEX);
  try {
    const get = async () => {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok) await (await caches.open(fresh ? LOAD : SAVED)).put(url, response.clone());
      return response;
    };
    return await (canFallBack ? within(get(), 8000) : get());
  } catch (error) {
    if (canFallBack) await saved.put(SLOW, new Response(String(Date.now())));
    throw error;
  }
}

// 화면이 끝까지 열렸다는 알림을 받으면 이번 한 벌을 보관합니다.
async function keep() {
  if (!await loading()) return;
  const [load, saved] = [await caches.open(LOAD), await caches.open(SAVED)];
  for (const request of await load.keys()) await saved.put(request, await load.match(request));
  await caches.delete(LOAD);
}
self.addEventListener('message', (event) => { if (event.data === 'ready') event.waitUntil(keep()); });

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  const url = origin + pathname;
  // Supabase·지도 타일·날씨 같은 다른 도메인은 건드리지 않습니다.
  if (request.method !== 'GET' || !url.startsWith(SCOPE)) return;
  if (request.mode !== 'navigate') event.respondWith(openFile(request, url));
  else if (url === SCOPE || url === INDEX) event.respondWith(openPage());
});

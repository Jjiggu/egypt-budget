// 붙인 파일의 내용. 이 기기(Cache Storage)에 먼저 두고 서버(Supabase Storage 비공개 버킷)와 맞춥니다.
// 오프라인에서도 열리도록 다른 기기에서 붙인 파일도 미리 받아 둡니다.
import { fileJobs, storageKind } from './logic/files.js';

const BUCKET = 'trip-files';
const GONE = 'egypt-trip-v2:files-gone:';
const PENDING = 'x-not-uploaded';
const cacheName = (uid) => `egypt-files:${uid}`;
const keyOf = (id) => new URL(`./__files/${id}`, document.baseURI).href;

export async function holdFile(uid, id, blob, type, pending) {
  await (await caches.open(cacheName(uid))).put(keyOf(id), new Response(blob, { headers: { 'content-type': type, ...(pending && { [PENDING]: '1' }) } }));
}
export async function heldBlob(uid, id) {
  return (await (await caches.open(cacheName(uid))).match(keyOf(id)))?.blob() ?? null;
}
export async function heldFiles(uid) {
  const cache = await caches.open(cacheName(uid));
  const held = {};
  for (const request of await cache.keys()) held[request.url.split('/').at(-1)] = (await cache.match(request))?.headers.has(PENDING) ?? false;
  return held;
}
export async function forgetFiles(uid) {
  try { localStorage.removeItem(GONE + uid); } catch { /* 저장소를 못 쓰는 브라우저 */ }
  await caches.delete(cacheName(uid));
}

export async function fetchFile(client, uid, id) {
  const { data, error } = await client.storage.from(BUCKET).download(`${uid}/${id}`);
  return { kind: storageKind(error), blob: data };
}

// 일정과 서버의 파일을 맞춥니다. onstep({ id: 상태 }) 로 진행을 알립니다. 일정 동기화가 끝난 뒤에만 부릅니다.
export async function syncFiles(client, uid, plans, onstep, stillMine) {
  const bucket = client.storage.from(BUCKET);
  const readGone = () => { try { return JSON.parse(localStorage.getItem(GONE + uid)) || {}; } catch { return {}; } };
  const jobs = fileJobs({ plans, held: await heldFiles(uid), gone: readGone(), now: Date.now() });
  const types = new Map(plans.flatMap(({ files = [] }) => files.map(({ id, type }) => [id, type])));
  let last = 'ok';
  for (const id of jobs.upload) {
    const blob = await heldBlob(uid, id);
    if (!blob) continue;
    const { error } = await bucket.upload(`${uid}/${id}`, blob, { contentType: types.get(id) });
    if (!stillMine()) return 'stop';
    const kind = storageKind(error);
    if (kind === 'retry' || kind === 'auth') return kind;
    if (kind === 'ok') await holdFile(uid, id, blob, types.get(id), false);
    onstep({ [id]: kind === 'ok' ? 'ready' : 'failed' });
  }
  for (const id of jobs.download) {
    const { kind, blob } = await fetchFile(client, uid, id);
    if (!stillMine()) return 'stop';
    if (kind === 'auth') return kind;
    if (kind === 'retry') { last = kind; continue; }
    if (kind === 'ok') await holdFile(uid, id, blob, types.get(id), false);
    onstep({ [id]: kind === 'ok' ? 'ready' : 'missing' });
  }
  if (jobs.remove.length) {
    const { error } = await bucket.remove(jobs.remove.map((id) => `${uid}/${id}`));
    if (!stillMine()) return 'stop';
    if (storageKind(error) === 'ok') {
      const cache = await caches.open(cacheName(uid));
      for (const id of jobs.remove) { await cache.delete(keyOf(id)); delete jobs.gone[id]; }
    }
  }
  try { localStorage.setItem(GONE + uid, JSON.stringify(jobs.gone)); } catch { /* 다음에 다시 셉니다 */ }
  return last;
}

// 일정에 붙인 파일(항공권·바우처)의 판단. 순수 함수만 둡니다. 파일 내용은 js/files.js 가 다룹니다.
export const FILE_TYPES = { 'application/pdf': 'PDF', 'image/jpeg': '사진', 'image/png': '사진', 'image/webp': '사진' };
export const FILE_LIMIT = { count: 10, bytes: 10 * 1024 * 1024 };
export const GONE_AFTER = 10 * 60000; // 지운 뒤 되돌릴 시간을 두고 이만큼 지나면 서버에서도 지웁니다

// 파일 앞부분 바이트 → 종류. 메일 앱이 준 파일은 이름이나 종류가 틀릴 때가 있어 내용으로 봅니다. 모르면 null.
export function sniffType(bytes) {
  const text = String.fromCharCode(...bytes.slice(0, 1024));
  if (text.includes('%PDF-')) return 'application/pdf';
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (text.startsWith('\x89PNG')) return 'image/png';
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// 붙일 수 없는 이유. 괜찮으면 ''.
export function fileProblem({ type, size, count }) {
  if (count >= FILE_LIMIT.count) return `한 일정에 ${FILE_LIMIT.count}개까지 붙일 수 있어요.`;
  if (!size) return '비어 있는 파일이에요.';
  if (!Object.hasOwn(FILE_TYPES, type)) return 'PDF나 사진(JPG, PNG)만 붙일 수 있어요.';
  if (size > FILE_LIMIT.bytes) return `${FILE_LIMIT.bytes / 1024 / 1024}MB까지 붙일 수 있어요.`;
  return '';
}

export const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`);
export const fileTitle = (name) => name.replace(/\.(pdf|jpe?g|png|webp)$/i, '') || name;

// 서류가 있는 일정. 끝나지 않은 일정(upcoming)은 날짜·시각 순으로 먼저, 끝난 일정(past)은 최근 것부터.
export function plansWithFiles(plans, today) {
  const list = plans.filter(({ files }) => files?.length)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
  const ended = (plan) => (plan.endDate || plan.date) < today;
  return { upcoming: list.filter((plan) => !ended(plan)), past: list.filter(ended).reverse() };
}

// 할 일. held: 이 기기에 있는 파일 { id: 아직 안 올렸는지 }, gone: 어느 일정에도 없게 된 시각 { id: ms }.
// 지운 것은 바로 없애지 않고 gone 에 적어 두었다가 GONE_AFTER 뒤에도 쓰는 일정이 없을 때만 없앱니다.
export function fileJobs({ plans, held, gone, now }) {
  const used = new Set(plans.flatMap(({ files = [] }) => files.map(({ id }) => id)));
  const nextGone = Object.fromEntries([...new Set([...Object.keys(gone), ...Object.keys(held)])].filter((id) => !used.has(id)).map((id) => [id, gone[id] ?? now]));
  return {
    upload: [...used].filter((id) => held[id] === true),
    download: [...used].filter((id) => !Object.hasOwn(held, id)),
    remove: Object.keys(nextGone).filter((id) => now - nextGone[id] >= GONE_AFTER),
    gone: nextGone,
  };
}

// 저장소 응답 → 'ok' | 'retry' | 'auth' | 'missing' | 'rejected'. 이미 올라가 있으면(409) 올린 것으로 봅니다.
export function storageKind(error) {
  if (!error) return 'ok';
  const status = Number(error.statusCode) || Number(error.status) || 0;
  if (status === 409) return 'ok';
  if (status === 401) return 'auth';
  if (status === 404) return 'missing';
  if (!status || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'rejected';
}

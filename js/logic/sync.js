// 저장과 동기화의 판단. 순수 함수만 둡니다(localStorage·DB·현재 시각은 store.js 가 읽어 넘깁니다).
import { DEFAULT_TRIP, NORMALIZERS, normalizeTrip } from '../model.js';

export const COLLECTIONS = ['plans', 'expenses', 'extras', 'saved', 'checks'];
const NAMES = { plans: '일정', expenses: '지출', extras: '예정 지출', saved: '저장한 장소', checks: '준비물' };

// 기기에 저장하는 문서.
// dirty: 아직 서버에 올리지 않은 변경 { trip: { 칸: 번호 }, plans: { id: 번호 }, … }, deleted: 서버에서 지울 것.
// 번호(seq)는 바뀔 때마다 커집니다. 올리는 사이 다시 바뀌었으면 번호가 달라 «아직 안 올림» 으로 남습니다.
export const emptyDoc = () => ({
  version: 2, seq: 0, trip: structuredClone(DEFAULT_TRIP), plans: [], expenses: [], extras: [], saved: [], checks: [],
  dirty: { trip: {}, plans: {}, expenses: {}, extras: {}, saved: {}, checks: {} },
  deleted: { plans: {}, expenses: {}, extras: {}, saved: {}, checks: {} },
});

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const omit = (map, id) => { const { [id]: _, ...rest } = map; return rest; };
const without = (list, id) => list.filter((item) => item.id !== id);

// 저장된 글자 → 문서. 읽을 수 없으면 null.
export function parseDoc(raw) {
  let saved;
  try { saved = JSON.parse(raw); } catch { return null; }
  if (!isObject(saved) || saved.version !== 2) return null;
  const doc = emptyDoc();
  doc.seq = Number.isSafeInteger(saved.seq) ? saved.seq : 0;
  const trip = normalizeTrip(isObject(saved.trip) ? saved.trip : {});
  if (!Object.keys(trip.errors).length) doc.trip = trip.item;
  for (const name of COLLECTIONS) {
    if (Array.isArray(saved[name])) doc[name] = saved[name].filter((item) => isObject(item) && typeof item.id === 'string');
    if (isObject(saved.deleted?.[name])) doc.deleted[name] = saved.deleted[name];
  }
  // 옛 묶음 이름('짐')이 기기에 남아 있으면 화면에서 빠지므로 읽을 때 새 이름으로 바꿉니다.
  doc.checks = doc.checks.map((item) => ({ ...item, group: NORMALIZERS.checks(item).item.group }));
  for (const name of ['trip', ...COLLECTIONS]) if (isObject(saved.dirty?.[name])) doc.dirty[name] = saved.dirty[name];
  return doc;
}

export function putItem(doc, name, item) {
  const seq = doc.seq + 1;
  return {
    ...doc, seq, [name]: [...without(doc[name], item.id), item],
    dirty: { ...doc.dirty, [name]: { ...doc.dirty[name], [item.id]: seq } },
    deleted: { ...doc.deleted, [name]: omit(doc.deleted[name], item.id) },
  };
}

// 한 번도 안 올린 항목도 지울 목록에 넣습니다. 지금 막 올라가는 중일 수 있기 때문입니다.
export function removeItem(doc, name, id) {
  if (!doc[name].some((item) => item.id === id)) return doc;
  const seq = doc.seq + 1;
  return {
    ...doc, seq, [name]: without(doc[name], id),
    dirty: { ...doc.dirty, [name]: omit(doc.dirty[name], id) },
    deleted: { ...doc.deleted, [name]: { ...doc.deleted[name], [id]: seq } },
  };
}

const TRIP_FIELDS = ['title', 'startDate', 'endDate', 'budget', 'EGP', 'USD'];
const tripValue = (trip, key) => (key in trip.rates ? trip.rates[key] : trip[key]);
const tripFrom = (values) => ({ title: values.title, startDate: values.startDate, endDate: values.endDate, budget: values.budget, rates: { EGP: values.EGP, USD: values.USD } });

// 바뀐 칸만 표시합니다. 다른 기기에서 고친 나머지 칸을 옛 값으로 덮지 않으려는 것입니다.
export function setTripValues(doc, trip) {
  const changed = TRIP_FIELDS.filter((key) => tripValue(doc.trip, key) !== tripValue(trip, key));
  if (!changed.length) return doc;
  const keys = new Set(changed);
  if (keys.has('startDate') || keys.has('endDate')) keys.add('startDate').add('endDate'); // 두 날짜는 짝이라 함께 올립니다
  const seq = doc.seq + 1;
  return { ...doc, seq, trip, dirty: { ...doc.dirty, trip: { ...doc.dirty.trip, ...Object.fromEntries([...keys].map((key) => [key, seq])) } } };
}

// 서버 목록과 합칩니다. 아직 안 올린 내 변경이 먼저이고, 지우기로 한 것은 되살리지 않으며, 다른 기기에서 지운 것은 사라집니다.
// remote 에 없는(못 불러온) 묶음은 그대로 둡니다. remote.trip 이 null 이면 서버에 설정이 아직 없는 것입니다.
export function mergeRemote(doc, remote) {
  const next = { ...doc };
  for (const name of COLLECTIONS) {
    if (!remote[name]) continue;
    const mine = doc.dirty[name], gone = doc.deleted[name];
    next[name] = [...remote[name].filter(({ id }) => !Object.hasOwn(mine, id) && !Object.hasOwn(gone, id)), ...doc[name].filter(({ id }) => Object.hasOwn(mine, id))];
  }
  if (remote.trip) next.trip = tripFrom(Object.fromEntries(TRIP_FIELDS.map((key) => [key, tripValue(Object.hasOwn(doc.dirty.trip, key) ? doc.trip : remote.trip, key)])));
  return next;
}

// 서버에 할 일: [{ name, kind: 'put' | 'delete', entries: [{ id, seq }] }]. 한 번에 보낼 만큼씩 나눕니다.
export function pendingJobs(doc, size = 50) {
  const jobs = [];
  const add = (name, kind, map) => {
    const entries = Object.entries(map).map(([id, seq]) => ({ id, seq }));
    for (let at = 0; at < entries.length; at += size) jobs.push({ name, kind, entries: entries.slice(at, at + size) });
  };
  if (Object.keys(doc.dirty.trip).length) add('trip', 'put', doc.dirty.trip);
  for (const name of COLLECTIONS) { add(name, 'delete', doc.deleted[name]); add(name, 'put', doc.dirty[name]); }
  return jobs;
}

const mapOf = (doc, { name, kind }) => (kind === 'delete' ? doc.deleted : doc.dirty)[name];
// 보내기 직전에 다시 봅니다. 그사이 바뀌었거나 되돌린 것은 뺍니다.
export const stillPending = (doc, job) => ({ ...job, entries: job.entries.filter(({ id, seq }) => mapOf(doc, job)[id] === seq) });

export function markDone(doc, job) {
  const side = job.kind === 'delete' ? 'deleted' : 'dirty';
  const map = { ...doc[side][job.name] };
  for (const { id, seq } of job.entries) if (map[id] === seq) delete map[id];
  return { ...doc, [side]: { ...doc[side], [job.name]: map } };
}

export const pendingCount = (doc) => (Object.keys(doc.dirty.trip).length ? 1 : 0)
  + COLLECTIONS.reduce((sum, name) => sum + Object.keys(doc.dirty[name]).length + Object.keys(doc.deleted[name]).length, 0);

// 서버 응답 → 'ok' | 'retry'(연결·서버 문제, 나중에 다시) | 'auth'(로그인 풀림) | 'rejected'(이 항목을 받지 않음)
export function resultKind({ error, status }) {
  if (!error) return 'ok';
  if (status === 401) return 'auth';
  if (!status || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'rejected';
}

const labelOf = (doc, { name, id }) => {
  if (name === 'trip') return '여행 설정';
  const item = doc[name].find((entry) => entry.id === id);
  return item?.title || item?.note || NAMES[name];
};

// 화면에 보여 줄 상태. failed: [{ name, id }] 서버가 받지 않은 것.
export function describeSync(doc, { online = true, busy = false, expired = false, failed = [], unread = false, uploads = 0, refused = 0 } = {}) {
  const pending = pendingCount(doc);
  const make = (state, message) => ({ state, pending: pending + uploads, message });
  if (expired) return make('auth', pending ? `로그인이 풀렸어요. 다시 로그인하면 ${pending}건을 올려요.` : '로그인이 풀렸어요. 기록은 이 기기에 있어요.');
  if (busy) return make('syncing', '동기화하는 중');
  if (failed.length) return make('error', `서버에 올리지 못한 기록이 있어요: ${labelOf(doc, failed[0])}${failed.length > 1 ? ` 외 ${failed.length - 1}건` : ''}. 이 기기에는 저장돼 있어요.`);
  if (!online) return make('offline', pending ? `오프라인이에요. ${pending}건은 연결되면 올려요.` : '오프라인이에요. 저장된 내용을 보고 있어요.');
  if (pending) return make('pending', `${pending}건은 기기에만 있어요. 곧 다시 올려요.`);
  if (refused) return make('error', `첨부 파일 ${refused}개를 서버에 올리지 못했어요. 이 기기에서는 열 수 있어요.`);
  if (uploads) return make('pending', `첨부 파일 ${uploads}개는 아직 이 기기에만 있어요.`);
  if (unread) return make('error', '서버에서 새 내용을 불러오지 못했어요. 저장된 내용을 보여 드려요.');
  return make('saved', '모두 저장됨');
}

// ── 예전 앱 자료 옮기기 ──
// 예전 모양: { budget, rate, expenses(synced), plans, deletedIds, settingsPending }. 일정은 온라인에서만 저장돼 모두 서버에 있습니다.
// 반환 { doc, lost }. lost 는 서버에 없는데 새 형식에 맞지 않아 옮기지 못한 수. 읽을 수 없는 자료면 null.
// current 가 있으면(새 앱을 쓴 뒤 예전 앱이 다시 열린 경우) 아직 안 올린 변경만 얹습니다. anonymous 는 로그인 전 기록이라 모두 올립니다.
export function migrateLegacy(raw, { current = null, anonymous = false } = {}) {
  let old;
  try { old = JSON.parse(raw); } catch { return null; }
  if (!isObject(old)) return null;
  let doc = current || emptyDoc();
  let lost = 0;

  const budget = Number.isSafeInteger(old.budget) && old.budget >= 0 ? old.budget : 0;
  const rate = Number.isFinite(old.rate) && old.rate > 0 && old.rate <= 1e6 ? old.rate : DEFAULT_TRIP.rates.EGP;
  const settingsPending = old.settingsPending === true || (!Object.hasOwn(old, 'settingsPending') && (budget > 0 || rate !== DEFAULT_TRIP.rates.EGP));
  if (!current || settingsPending) {
    const { item, errors } = normalizeTrip({ ...doc.trip, budget, rates: { ...doc.trip.rates, EGP: rate } });
    if (!Object.keys(errors).length) {
      if (settingsPending) {
        doc = setTripValues(doc, item);
        doc = { ...doc, dirty: { ...doc.dirty, trip: { budget: doc.seq, EGP: doc.seq, ...doc.dirty.trip } } };
      } else doc = { ...doc, trip: item };
    }
  }

  for (const id of Array.isArray(old.deletedIds) ? old.deletedIds.filter((value) => typeof value === 'string') : []) {
    if (Object.hasOwn(doc.dirty.expenses, id)) continue;
    const seq = doc.seq + 1;
    doc = { ...doc, seq, expenses: without(doc.expenses, id), deleted: { ...doc.deleted, expenses: { ...doc.deleted.expenses, [id]: seq } } };
  }
  for (const input of Array.isArray(old.expenses) ? old.expenses.filter(isObject) : []) {
    const pending = anonymous || input.synced !== true;
    if (current && (!pending || Object.hasOwn(doc.deleted.expenses, input.id) || doc.expenses.some(({ id }) => id === input.id))) continue;
    const { item, errors } = NORMALIZERS.expenses(typeof input.note === 'string' ? { ...input, note: input.note.slice(0, 80) } : input);
    if (Object.keys(errors).length) { if (pending) lost += 1; continue; }
    doc = pending ? putItem(doc, 'expenses', item) : { ...doc, expenses: [...without(doc.expenses, item.id), item] };
  }
  if (!current) {
    for (const input of Array.isArray(old.plans) ? old.plans.filter(isObject) : []) {
      const { item, errors } = NORMALIZERS.plans(input);
      if (Object.keys(errors).length) { if (anonymous) lost += 1; continue; }
      doc = anonymous ? putItem(doc, 'plans', item) : { ...doc, plans: [...without(doc.plans, item.id), item] };
    }
  }
  return { doc, lost };
}

// ── 서버 행 ↔ 앱 항목 (supabase/v2.sql, extras.sql 의 열 이름) ──
const time = (ms) => new Date(Math.min(Math.max(ms, 0), 4102444800000)).toISOString();
const number = (value) => (value === null || value === undefined ? null : Number(value));
const created = (row) => Date.parse(row.created_at) || 0;
export const TABLES = {
  plans: {
    table: 'trip_wallet_plans', conflict: 'id',
    toRow: (item) => ({
      id: item.id, starts_on: item.date, ends_on: item.endDate, start_time: item.time, end_time: item.endTime, category: item.category, title: item.title,
      place: item.place, city: item.city, lat: item.lat, lng: item.lng, place_id: item.placeId, booking_status: item.status, currency: item.currency, amount: item.amount, pay_method: item.method,
      note: item.note, link: item.link, from_place: item.from, to_place: item.to, vehicle: item.vehicle, files: item.files || [], created_at: time(item.createdAt),
    }),
    fromRow: (row) => ({
      id: row.id, date: row.starts_on, endDate: row.ends_on, time: row.start_time, endTime: row.end_time, category: row.category, title: row.title,
      place: row.place, city: row.city, lat: number(row.lat), lng: number(row.lng), placeId: row.place_id, status: row.booking_status, currency: row.currency, amount: number(row.amount), method: row.pay_method,
      note: row.note, link: row.link, from: row.from_place, to: row.to_place, vehicle: row.vehicle, files: row.files, createdAt: created(row),
    }),
  },
  expenses: {
    table: 'trip_wallet_expenses', conflict: 'id',
    toRow: (item) => ({
      id: item.id, spent_on: item.date, category: item.category, note: item.note, currency: item.currency, amount: item.amount,
      exchange_rate: item.rate, won: item.won, method: item.method, plan_id: item.planId, created_at: time(item.createdAt),
    }),
    fromRow: (row) => ({
      id: row.id, date: row.spent_on, category: row.category, note: row.note, currency: row.currency, amount: Number(row.amount),
      rate: number(row.exchange_rate), won: Number(row.won), method: row.method, planId: row.plan_id, createdAt: created(row),
    }),
  },
  extras: {
    table: 'trip_wallet_extras', conflict: 'user_id,id',
    toRow: (item) => ({ id: item.id, category: item.category, title: item.title, currency: item.currency, amount: item.amount, pay_method: item.method, created_at: time(item.createdAt) }),
    fromRow: (row) => ({ id: row.id, category: row.category, title: row.title, currency: row.currency, amount: Number(row.amount), method: row.pay_method, createdAt: created(row) }),
  },
  saved: {
    table: 'trip_wallet_saved', conflict: 'user_id,id',
    toRow: (item) => ({ id: item.id, place_id: item.placeId, created_at: time(item.createdAt) }),
    fromRow: (row) => ({ id: row.id, placeId: row.place_id, createdAt: created(row) }),
  },
  checks: {
    table: 'trip_wallet_checks', conflict: 'user_id,id',
    toRow: (item) => ({ id: item.id, group_name: item.group, title: item.title, done: item.done, created_at: time(item.createdAt) }),
    fromRow: (row) => ({ id: row.id, group: row.group_name, title: row.title, done: row.done, createdAt: created(row) }),
  },
};
export const readRows = (name, rows) => rows.map((row) => NORMALIZERS[name](TABLES[name].fromRow(row)))
  .filter(({ errors }) => !Object.keys(errors).length).map(({ item }) => item);

const TRIP_COLUMNS = { title: 'trip_title', startDate: 'starts_on', endDate: 'ends_on', budget: 'budget_krw', EGP: 'egp_to_krw', USD: 'usd_to_krw' };
export const tripToRow = (trip, keys) => Object.fromEntries(keys.map((key) => [TRIP_COLUMNS[key], tripValue(trip, key)]));
export function tripFromRow(row) {
  if (!row) return null;
  const value = (key) => row[TRIP_COLUMNS[key]] ?? undefined;
  const { item, errors } = normalizeTrip({ title: value('title'), startDate: value('startDate'), endDate: value('endDate'), budget: value('budget'), rates: { EGP: value('EGP'), USD: value('USD') } });
  return Object.keys(errors).length ? undefined : item;
}

// ── 백업 파일 ──
export const makeBackup = (state) => ({ app: 'egypt-trip', version: 2, trip: state.trip, plans: state.plans, expenses: state.expenses, extras: state.extras, saved: state.saved, checks: state.checks });

// 파일 글자 → { data, counts, skipped, summary } 또는 { error }. trip 은 일부 칸만 있어도 되고, 없는 칸은 지금 값을 둡니다.
export function readBackup(text, currentTrip) {
  let file;
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return { error: '파일을 읽지 못했어요. 이 앱에서 내보낸 JSON 파일인지 확인해 주세요.' }; }
  if (!isObject(file) || file.app !== 'egypt-trip') return { error: '이 앱의 백업 파일이 아니에요.' };
  if (file.version !== 2) return { error: '지원하지 않는 버전의 백업 파일이에요.' };
  const data = { trip: null };
  const counts = {};
  let skipped = 0;
  if (isObject(file.trip) && Object.keys(file.trip).length) {
    const { item, errors } = normalizeTrip({ ...currentTrip, ...file.trip, rates: { ...currentTrip.rates, ...(isObject(file.trip.rates) ? file.trip.rates : {}) } });
    if (Object.keys(errors).length) skipped += 1; else data.trip = item;
  }
  for (const name of COLLECTIONS) {
    const items = new Map();
    for (const input of Array.isArray(file[name]) ? file[name] : []) {
      const { item, errors } = NORMALIZERS[name](isObject(input) ? input : {});
      if (Object.keys(errors).length) skipped += 1; else items.set(item.id, item);
    }
    data[name] = [...items.values()];
    counts[name] = items.size;
  }
  const parts = COLLECTIONS.filter((name) => counts[name]).map((name) => `${NAMES[name]} ${counts[name]}건`);
  if (data.trip) parts.unshift('여행 설정');
  if (!parts.length) return { error: skipped ? '가져올 수 있는 기록이 없어요. 파일 내용을 확인해 주세요.' : '파일에 기록이 없어요.' };
  return { data, counts, skipped, summary: parts.join(', ') };
}

export function applyBackup(doc, data) {
  let next = data.trip ? setTripValues(doc, data.trip) : doc;
  for (const name of COLLECTIONS) for (const item of data[name]) next = putItem(next, name, item);
  return next;
}

// ── 주소(#) ──
export const ROUTES = ['home', 'plan', 'money', 'places', 'more', 'files', 'checks', 'guide', 'settings', 'login'];
export function parseRoute(hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  return ROUTES.includes(path) ? { path, params: Object.fromEntries(new URLSearchParams(query)) } : { path: 'home', params: {} };
}
export function routeHash(path, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== null && value !== undefined && value !== '')).toString();
  return `#/${path}${query ? `?${query}` : ''}`;
}

// 로그인 칸에 넣은 글자 → { code } 숫자 코드, { hash } 메일 링크 속 토큰, 둘 다 아니면 null.
// 메일 앱이 링크를 다른 주소로 감싸(%3F, %26) 둔 것도 풉니다. 링크를 열지는 않습니다.
export function readLogin(text) {
  let value = text.trim();
  const digits = value.replace(/[\s-]/g, '');
  if (/^\d{6,10}$/.test(digits)) return { code: digits };
  for (let turn = 0; turn < 3; turn += 1) {
    const hash = value.match(/\/auth\/v1\/verify\?(?:[^\s#]*&)?token=([\w-]{20,})/)?.[1];
    if (hash) return { hash };
    try { value = decodeURIComponent(value); } catch { return null; }
  }
  return null;
}

// 로그인 링크가 돌아온 주소인지. 아니면 null, 맞으면 { error }(성공이면 '').
export function authReturn(hash) {
  const values = new URLSearchParams(hash.replace(/^#/, ''));
  if (values.has('access_token')) return { error: '' };
  if (!values.has('error') && !values.has('error_code') && !values.has('error_description')) return null;
  return { error: values.get('error_code') === 'otp_expired' ? '로그인 링크가 만료됐거나 이미 쓴 링크예요. 메일을 새로 받아 주세요.' : '로그인 링크를 확인하지 못했어요. 메일을 새로 받아 주세요.' };
}

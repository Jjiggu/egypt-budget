import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRIP, NORMALIZERS } from '../js/model.js';
import {
  TABLES, applyBackup, authReturn, describeSync, emptyDoc, makeBackup, markDone, mergeRemote, migrateLegacy, parseDoc, parseRoute, pendingCount, pendingJobs, readLogin,
  putItem, readBackup, readRows, removeItem, resultKind, routeHash, setTripValues, stillPending, tripFromRow, tripToRow,
} from '../js/logic/sync.js';

const plan = (id, extra) => NORMALIZERS.plans({ id, date: '2030-01-04', category: '관광', title: `일정 ${id}`, createdAt: 1, ...extra }).item;
const expense = (id, extra) => NORMALIZERS.expenses({ id, date: '2030-01-04', category: '식비', currency: 'EGP', amount: 100, rate: 24.8, createdAt: 1, ...extra }).item;
const ids = (list) => list.map(({ id }) => id).sort();
const synced = (doc) => pendingJobs(doc).reduce(markDone, doc);

test('등록·수정·삭제는 올릴 목록에 남고, 올린 뒤에는 사라진다', () => {
  let doc = putItem(putItem(emptyDoc(), 'plans', plan('a')), 'expenses', expense('e'));
  assert.equal(pendingCount(doc), 2);
  doc = synced(doc);
  assert.equal(pendingCount(doc), 0);
  doc = removeItem(putItem(doc, 'plans', plan('a', { title: '고침' })), 'plans', 'a');
  assert.deepEqual([ids(doc.plans), Object.keys(doc.dirty.plans), Object.keys(doc.deleted.plans)], [[], [], ['a']]);
  assert.equal(removeItem(doc, 'plans', '없음'), doc);
});
test('삭제를 되돌리면 삭제 대기가 풀리고 다시 올린다', () => {
  const doc = putItem(removeItem(synced(putItem(emptyDoc(), 'plans', plan('a'))), 'plans', 'a'), 'plans', plan('a'));
  assert.deepEqual([ids(doc.plans), Object.keys(doc.dirty.plans), Object.keys(doc.deleted.plans)], [['a'], ['a'], []]);
});
test('올리는 사이 다시 고친 것은 «아직 안 올림» 으로 남는다', () => {
  const before = putItem(emptyDoc(), 'plans', plan('a'));
  const [job] = pendingJobs(before);
  const after = putItem(before, 'plans', plan('a', { title: '그새 고침' }));
  assert.equal(pendingCount(markDone(after, job)), 1);
  assert.deepEqual(stillPending(after, job).entries, []);
  const removed = removeItem(before, 'plans', 'a');
  assert.equal(pendingCount(markDone(removed, job)), 1);
});
test('합치기: 내 변경이 먼저, 지운 것은 되살리지 않고, 다른 기기에서 지운 것은 사라진다', () => {
  let doc = synced(['a', 'b', 'c'].reduce((next, id) => putItem(next, 'plans', plan(id)), emptyDoc()));
  doc = removeItem(putItem(putItem(doc, 'plans', plan('a', { title: '내가 고침' })), 'plans', plan('new')), 'plans', 'b');
  const merged = mergeRemote(doc, { plans: [plan('a', { title: '서버' }), plan('b'), plan('d')] });
  assert.deepEqual(ids(merged.plans), ['a', 'd', 'new']);
  assert.equal(merged.plans.find(({ id }) => id === 'a').title, '내가 고침');
});
test('합치기: 내가 고친 항목이 다른 기기에서 지워졌어도 내 것을 지킨다', () => {
  const doc = putItem(emptyDoc(), 'plans', plan('a'));
  assert.deepEqual(ids(mergeRemote(doc, { plans: [] }).plans), ['a']);
});
test('합치기: 못 불러온 묶음은 그대로 둔다', () => {
  const doc = synced(putItem(putItem(emptyDoc(), 'plans', plan('a')), 'expenses', expense('e')));
  const merged = mergeRemote(doc, { plans: [], expenses: undefined });
  assert.deepEqual([ids(merged.plans), ids(merged.expenses)], [[], ['e']]);
});
test('여행 설정은 내가 바꾼 칸만 지키고 나머지는 서버를 따른다', () => {
  const doc = setTripValues(emptyDoc(), { ...DEFAULT_TRIP, budget: 5000 });
  assert.deepEqual(Object.keys(doc.dirty.trip), ['budget']);
  const merged = mergeRemote(doc, { trip: { ...DEFAULT_TRIP, title: '서버 제목', budget: 1, rates: { EGP: 30, USD: 1400 } } });
  assert.deepEqual([merged.trip.title, merged.trip.budget, merged.trip.rates], ['서버 제목', 5000, { EGP: 30, USD: 1400 }]);
  assert.deepEqual(tripToRow(merged.trip, ['budget', 'EGP']), { budget_krw: 5000, egp_to_krw: 30 });
  assert.equal(mergeRemote(doc, { trip: null }).trip.budget, 5000);
});
test('여행 날짜는 한쪽만 바꿔도 둘 다 올린다', () => {
  const doc = setTripValues(emptyDoc(), { ...DEFAULT_TRIP, startDate: '2030-01-04' });
  assert.deepEqual(Object.keys(doc.dirty.trip), ['startDate', 'endDate']);
  assert.equal(setTripValues(doc, doc.trip), doc);
});
test('할 일은 정한 크기로 나눈다', () => {
  const doc = Array.from({ length: 5 }, (_, index) => `p${index}`).reduce((next, id) => putItem(next, 'plans', plan(id)), emptyDoc());
  assert.deepEqual(pendingJobs(doc, 2).map(({ entries }) => entries.length), [2, 2, 1]);
});
test('서버 응답을 나눈다', () => {
  assert.equal(resultKind({ error: null, status: 201 }), 'ok');
  for (const status of [0, undefined, 408, 429, 500, 503]) assert.equal(resultKind({ error: {}, status }), 'retry');
  assert.equal(resultKind({ error: {}, status: 401 }), 'auth');
  for (const status of [400, 403, 404, 409]) assert.equal(resultKind({ error: {}, status }), 'rejected');
});
test('동기화 상태 문구', () => {
  const doc = putItem(putItem(emptyDoc(), 'plans', plan('a')), 'expenses', expense('e'));
  assert.deepEqual(describeSync(emptyDoc()), { state: 'saved', pending: 0, message: '모두 저장됨' });
  assert.equal(describeSync(doc, { online: false }).message, '오프라인이에요. 2건은 연결되면 올려요.');
  assert.match(describeSync(doc, { failed: [{ name: 'plans', id: 'a' }, { name: 'expenses', id: 'e' }] }).message, /일정 a 외 1건/);
  assert.equal(describeSync(doc, { expired: true, online: false }).state, 'auth');
  assert.equal(describeSync(emptyDoc(), { unread: true }).state, 'error');
});
test('저장한 문서를 그대로 다시 읽고, 깨진 글자는 null', () => {
  const doc = removeItem(putItem(putItem(emptyDoc(), 'plans', plan('a')), 'plans', plan('b')), 'plans', 'b');
  assert.deepEqual(parseDoc(JSON.stringify(doc)), doc);
  for (const raw of [null, '', '{', '[]', '{"version":1}']) assert.equal(parseDoc(raw), null);
});

const oldExpense = (id, extra) => ({ id, date: '2030-01-04', category: '식비', note: '점심', currency: 'EGP', amount: 100, rate: 24.8, won: 2480, createdAt: 5, synced: true, ...extra });
const oldState = (extra) => JSON.stringify({
  budget: 3000000, rate: 25.5, settingsPending: false, deletedIds: ['gone'],
  expenses: [oldExpense('up'), oldExpense('wait', { synced: false, won: 2500 }), oldExpense('krw', { currency: 'KRW', amount: 5000, rate: null, won: 5000 })],
  plans: [{ id: 'p', date: '2030-01-05', endDate: null, time: '09:00', category: '관광', title: '예시', place: '예시 장소', status: '예약됨', currency: 'EGP', amount: null, note: '', link: '', createdAt: 7 }],
  ...extra,
});
test('예전 자료: 모든 기록이 옮겨지고 안 올린 것만 올릴 목록에 남는다', () => {
  const { doc, lost } = migrateLegacy(oldState());
  assert.equal(lost, 0);
  assert.deepEqual([doc.trip.budget, doc.trip.rates], [3000000, { EGP: 25.5, USD: 1338 }]);
  assert.deepEqual([ids(doc.expenses), ids(doc.plans)], [['krw', 'up', 'wait'], ['p']]);
  assert.deepEqual([Object.keys(doc.dirty.expenses), Object.keys(doc.dirty.plans), Object.keys(doc.dirty.trip), Object.keys(doc.deleted.expenses)], [['wait'], [], [], ['gone']]);
  assert.equal(doc.expenses.find(({ id }) => id === 'wait').won, 2500);
  assert.deepEqual([doc.plans[0].time, doc.plans[0].status, doc.plans[0].createdAt], ['09:00', '예약됨', 7]);
});
test('예전 자료: 안 올린 설정은 예산과 환율만 올린다', () => {
  assert.deepEqual(Object.keys(migrateLegacy(oldState({ settingsPending: true })).doc.dirty.trip).sort(), ['EGP', 'budget']);
  assert.deepEqual(Object.keys(migrateLegacy('{"budget":0,"rate":24.8,"settingsPending":true}').doc.dirty.trip).sort(), ['EGP', 'budget']);
  assert.deepEqual(Object.keys(migrateLegacy('{"budget":100,"expenses":[]}').doc.dirty.trip).sort(), ['EGP', 'budget']);
});
test('예전 자료: 로그인 전 기록은 모두 올린다', () => {
  const { doc } = migrateLegacy(oldState(), { anonymous: true });
  assert.deepEqual([Object.keys(doc.dirty.expenses).length, Object.keys(doc.dirty.plans)], [3, ['p']]);
});
test('예전 자료: 옮기지 못한 안 올린 기록을 센다', () => {
  assert.equal(migrateLegacy(oldState({ expenses: [oldExpense('x', { date: '0203-01-04', synced: false }), oldExpense('y', { date: '0203-01-04' })] })).lost, 1);
  for (const raw of ['{', 'null', '3']) assert.equal(migrateLegacy(raw), null);
});
test('예전 자료: 빈 값과 깨진 값이 있어도 읽을 수 있는 것은 옮긴다', () => {
  for (const raw of ['{}', '{"expenses":null,"plans":"x","deletedIds":{}}', '{"budget":0,"rate":24.8,"expenses":[],"plans":[],"deletedIds":[],"settingsPending":false}']) {
    assert.deepEqual(migrateLegacy(raw), { doc: emptyDoc(), lost: 0 });
  }
  const { doc, lost } = migrateLegacy(oldState({ budget: -5, rate: 'x', deletedIds: [null, 3, 'gone'], expenses: [null, 7, {}, oldExpense('ok', { synced: false, note: null, createdAt: null })], plans: [null, { id: 'p' }] }));
  assert.deepEqual([doc.trip.budget, doc.trip.rates.EGP, ids(doc.expenses), doc.plans, Object.keys(doc.deleted.expenses), lost], [0, 24.8, ['ok'], [], ['gone'], 1]);
  assert.equal(migrateLegacy(''), null);
});
test('예전 자료를 옮긴 뒤 서버 목록과 합쳐도 안 올린 기록이 남는다', () => {
  const { doc } = migrateLegacy(oldState());
  const merged = mergeRemote(parseDoc(JSON.stringify(doc)), { plans: [plan('p'), plan('server')], expenses: [expense('up'), expense('gone')], trip: null });
  assert.deepEqual([ids(merged.plans), ids(merged.expenses), pendingCount(merged), merged.trip.budget], [['p', 'server'], ['up', 'wait'], 2, 3000000]);
});
test('예전 앱이 다시 열렸다면 안 올린 변경만 얹고 새 앱의 기록은 지킨다', () => {
  let current = synced(putItem(putItem(emptyDoc(), 'expenses', expense('gone')), 'expenses', expense('mine')));
  current = setTripValues(current, { ...current.trip, title: '새 제목', budget: 7 });
  const { doc } = migrateLegacy(oldState(), { current });
  assert.deepEqual([ids(doc.expenses), doc.trip.title, doc.trip.budget, doc.plans.length], [['mine', 'wait'], '새 제목', 7, 0]);
  const again = removeItem(doc, 'expenses', 'wait');
  assert.deepEqual(ids(migrateLegacy(oldState(), { current: again }).doc.expenses), ['mine']);
});

test('기기에 남은 옛 묶음 짐은 읽을 때 생활용품이 된다', () => {
  const item = { id: 'c', group: '짐', title: '보조 배터리', done: false, createdAt: 1 };
  assert.deepEqual(parseDoc(JSON.stringify({ ...emptyDoc(), checks: [item] })).checks, [{ ...item, group: '생활용품' }]);
});
test('서버 행으로 바꿨다가 되돌려도 같다', () => {
  const items = {
    plans: plan('a', { endDate: '2030-01-05', time: '21:00', endTime: '07:30', category: '항공', place: '공항', city: '룩소르', lat: 25.7, lng: 32.6, placeId: 'karnak', currency: 'USD', amount: 90.5, method: '카드', from: '카이로', to: '룩소르', vehicle: 'EX1', note: '메모', link: 'https://example.com', status: '예약됨' }),
    expenses: expense('e', { currency: 'USD', amount: 33, rate: 1338, method: '현금', planId: 'a' }),
    extras: { id: 'x', category: '팁', title: '가이드 팁', currency: 'USD', amount: 20.5, method: '현금', createdAt: 1 },
    saved: { id: 's', placeId: 'karnak', createdAt: 1 },
    checks: { id: 'c', group: '전자기기', title: '보조 배터리', done: true, createdAt: 1 },
  };
  for (const [name, item] of Object.entries(items)) assert.deepEqual(readRows(name, [TABLES[name].toRow(item)]), [item]);
});
test('이전 SQL 이 아직 없어 새 열이 빠진 행도 읽는다', () => {
  const [item] = readRows('expenses', [{ id: 'e', spent_on: '2030-01-04', category: '식비', note: '', currency: 'EGP', amount: 100, exchange_rate: 24.8, won: 2480, created_at: '2030-01-04T00:00:00+00:00' }]);
  assert.deepEqual([item.won, item.method, item.planId], [2480, null, null]);
  assert.deepEqual(tripFromRow({ budget_krw: 100, egp_to_krw: 25 }), { ...DEFAULT_TRIP, budget: 100, rates: { EGP: 25, USD: 1338 } });
  assert.equal(tripFromRow(null), null);
});

test('백업: 내보낸 것을 다시 읽고, 같은 번호는 덮어쓰며, 틀린 항목은 센다', () => {
  const file = makeBackup({ user: { id: 'u' }, trip: { ...DEFAULT_TRIP, budget: 10 }, plans: [plan('a')], expenses: [expense('e')], saved: [], checks: [] });
  assert.equal('user' in file, false);
  const { data, counts, skipped, summary } = readBackup(`\uFEFF${JSON.stringify({ ...file, plans: [...file.plans, { id: 'bad' }, null] })}`, DEFAULT_TRIP);
  assert.deepEqual([counts.plans, counts.expenses, skipped, summary], [1, 1, 2, '여행 설정, 일정 1건, 지출 1건']);
  const doc = applyBackup(putItem(putItem(emptyDoc(), 'plans', plan('a', { title: '옛 제목' })), 'plans', plan('b')), data);
  assert.deepEqual([ids(doc.plans), doc.plans.find(({ id }) => id === 'a').title, doc.trip.budget, pendingCount(doc)], [['a', 'b'], '일정 a', 10, 4]);
});
test('백업: trip 은 일부만 있어도 되고 나머지는 지금 값을 둔다', () => {
  const current = { ...DEFAULT_TRIP, budget: 500, rates: { EGP: 30, USD: 1400 } };
  assert.deepEqual(readBackup('{"app":"egypt-trip","version":2,"trip":{"title":"예시","rates":{"USD":1500}}}', current).data.trip, { ...current, title: '예시', rates: { EGP: 30, USD: 1500 } });
  assert.equal(readBackup('{"app":"egypt-trip","version":2,"plans":[]}', current).error, '파일에 기록이 없어요.');
});
test('백업이 아닌 파일은 오류', () => {
  for (const text of ['x', '[]', '{}', '{"app":"egypt-trip","version":3}', '{"app":"egypt-trip","version":2,"plans":[{}]}']) assert.ok(readBackup(text, DEFAULT_TRIP).error);
});

test('주소와 로그인 링크', () => {
  assert.deepEqual(parseRoute('#/plan?date=2030-01-05'), { path: 'plan', params: { date: '2030-01-05' } });
  for (const hash of ['', '#', '#/', '#/none', '#access_token=x']) assert.deepEqual(parseRoute(hash), { path: 'home', params: {} });
  assert.equal(routeHash('places', { id: 'a b', x: undefined }), '#/places?id=a+b');
  assert.deepEqual(parseRoute(routeHash('places', { id: 'a&b=가' })).params, { id: 'a&b=가' });
  assert.equal(authReturn('#/plan?date=2030-01-05'), null);
  assert.deepEqual(authReturn('#access_token=x&refresh_token=y'), { error: '' });
  assert.match(authReturn('#error=access_denied&error_code=otp_expired').error, /만료/);
});

test('로그인 칸은 메일 링크와 숫자 코드를 모두 읽고, 다른 글자는 받지 않는다', () => {
  const hash = 'a1b2c3d4'.repeat(7);
  const link = `https://demo.supabase.co/auth/v1/verify?token=${hash}&type=magiclink&redirect_to=https://example.com/app/`;
  assert.deepEqual(readLogin(` ${link}\n`), { hash });
  assert.deepEqual(readLogin(link.replace('?token', '?type=signup&token')), { hash });
  assert.deepEqual(readLogin(`https://mail.example.com/url?q=${encodeURIComponent(link)}&s=1`), { hash });
  assert.deepEqual(readLogin('123 456'), { code: '123456' });
  for (const bad of ['', '12345', 'https://example.com/', '%E0%A4%A', 'https://example.com/app/#access_token=x']) assert.equal(readLogin(bad), null);
});

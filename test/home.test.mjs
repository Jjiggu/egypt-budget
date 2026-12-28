import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRIP, normalizePlan } from '../js/model.js';
import { cityNames, nowAndNext, readForecast, readiness, readinessLists, skyLabel, stayTonight, tripPatch, tripPhase, upcomingBookings, weatherDays, weatherUrl } from '../js/logic/home.js';

const plan = (id, extra) => normalizePlan({ id, date: '2030-01-05', category: '관광', title: id, ...extra }).item;
const trip = { ...DEFAULT_TRIP, startDate: '2030-01-04', endDate: '2030-01-08' };
const names = ({ current, next }) => [current?.id ?? null, next?.id ?? null];

test('여행 전·중·후를 나눈다', () => {
  assert.equal(tripPhase(DEFAULT_TRIP, [], '2030-01-01').phase, 'none');
  assert.deepEqual([tripPhase(trip, [], '2030-01-01').phase, tripPhase(trip, [], '2030-01-01').daysLeft], ['before', 3]);
  const during = tripPhase(trip, [], '2030-01-04');
  assert.deepEqual([during.phase, during.day, during.total], ['during', 1, 5]);
  assert.equal(tripPhase(trip, [], '2030-01-08').phase, 'during');
  assert.equal(tripPhase(trip, [], '2030-01-09').phase, 'after');
  assert.equal(tripPhase(DEFAULT_TRIP, [plan('a')], '2030-01-04').daysLeft, 1);
  assert.equal(tripPhase({ ...DEFAULT_TRIP, startDate: '2030-01-04' }, [], '2030-01-01').daysLeft, 3);
});
test('지금과 다음 일정', () => {
  const plans = [plan('아침', { time: '09:00', endTime: '11:00' }), plan('점심', { time: '13:00' }), plan('호텔', { category: '숙소', time: '15:00', endDate: '2030-01-07' }), plan('시각없음'), plan('내일', { date: '2030-01-06', time: '08:00' }), plan('모레', { date: '2030-01-07', time: '08:00' })];
  assert.deepEqual(names(nowAndNext(plans, '2030-01-05', '08:59')), [null, '아침']);
  assert.deepEqual(names(nowAndNext(plans, '2030-01-05', '09:00')), ['아침', '점심']);
  assert.deepEqual(names(nowAndNext(plans, '2030-01-05', '11:00')), [null, '점심']);
  assert.deepEqual(names(nowAndNext(plans, '2030-01-05', '14:59')), ['점심', '호텔']);
  assert.deepEqual(names(nowAndNext(plans, '2030-01-05', '16:00')), [null, '내일']);
  assert.deepEqual(names(nowAndNext(plans, '2030-01-07', '09:59')), ['모레', null]);
});
test('밤을 넘기는 이동은 다음 날 아침까지 지금이다', () => {
  const train = [plan('열차', { category: '이동', time: '21:00', endTime: '06:30', endDate: '2030-01-06' })];
  assert.deepEqual(names(nowAndNext(train, '2030-01-06', '06:29')), ['열차', null]);
  assert.deepEqual(names(nowAndNext(train, '2030-01-06', '06:30')), [null, null]);
  assert.deepEqual(names(nowAndNext([plan('밤', { time: '23:30' })], '2030-01-06', '01:29')), ['밤', null]);
  assert.deepEqual(names(nowAndNext([plan('비행', { time: '22:00', endTime: '02:00' })], '2030-01-06', '01:00')), ['비행', null]);
});
test('끝나는 시각 없는 여러 날 투어는 마지막 날 끝까지 지금이다', () => {
  const at = (extra, today, now) => names(nowAndNext([plan('투어', { category: '투어', date: '2030-01-04', time: '09:00', endDate: '2030-01-06', ...extra })], today, now))[0];
  assert.deepEqual([at({}, '2030-01-04', '08:59'), at({}, '2030-01-06', '10:00'), at({}, '2030-01-06', '23:59'), at({}, '2030-01-07', '00:00')], [null, '투어', '투어', null]);
  assert.deepEqual([at({ endTime: '15:00' }, '2030-01-06', '15:00'), at({ category: '이동' }, '2030-01-06', '10:00'), at({ category: '숙소' }, '2030-01-05', '10:00')], [null, null, null]);
});
test('예약 전인 숙소는 박 수로 센다', () => {
  const stay = (id, date, endDate, status) => plan(id, { category: '숙소', date, endDate, status });
  const count = (...plans) => { const { nights, unbooked } = readiness(trip, plans, []); return [nights, unbooked]; };
  assert.deepEqual(count(stay('a', '2030-01-04', '2030-01-07', '미예약'), stay('b', '2030-01-07', '2030-01-08', '예약됨')), [0, 3]);
  assert.deepEqual(count(stay('a', '2030-01-04', '2030-01-06', '확인 필요')), [2, 2]);
  assert.deepEqual(count(stay('a', '2030-01-04', '2030-01-08', '예약됨')), [0, 0]);
  // 같은 밤에 예약된 숙소가 있으면 세지 않습니다.
  assert.deepEqual(count(stay('a', '2030-01-04', '2030-01-08', '미예약'), stay('b', '2030-01-04', '2030-01-06', '예약됨'), stay('c', '2030-01-06', '2030-01-07', '예약 불필요')), [0, 1]);
});
test('설정 폼은 고친 칸만 넘긴다', () => {
  const base = { title: '예시', startDate: '2030-01-04', endDate: '2030-01-08', budget: '1000000', EGP: '24.8', USD: '1338' };
  assert.deepEqual(tripPatch(base, base), {});
  assert.deepEqual(tripPatch(base, { ...base, budget: '2000000' }), { budget: '2000000' });
  assert.deepEqual(tripPatch(base, { ...base, title: '', EGP: '30' }), { title: '', rates: { EGP: 30 } });
  assert.deepEqual(tripPatch(base, { ...base, startDate: '', endDate: '', USD: '' }), { startDate: '', endDate: '', rates: { USD: 0 } });
  // 폼을 여는 동안 서버에서 받은 환율이 남습니다.
  const server = { ...trip, budget: 1000000, rates: { EGP: 30, USD: 1400 } };
  assert.deepEqual({ ...server, ...tripPatch(base, { ...base, budget: '2000000' }) }.rates, { EGP: 30, USD: 1400 });
});
test('오늘 밤 숙소는 체크아웃 날 밤을 빼고 찾는다', () => {
  const hotel = [plan('호텔', { category: '숙소', endDate: '2030-01-07' })];
  assert.equal(stayTonight(hotel, '2030-01-06')?.id, '호텔');
  assert.equal(stayTonight(hotel, '2030-01-07'), null);
});
test('준비 상황', () => {
  const plans = [plan('a', { status: '예약됨' }), plan('b'), plan('c', { status: '확인 필요' }), plan('h', { category: '숙소', date: '2030-01-04', endDate: '2030-01-06', status: '예약됨' })];
  assert.deepEqual(readiness(trip, plans, [{ done: true }, { done: false }]), { booking: 2, nights: 2, unbooked: 0, checks: 1, noChecks: false });
});
test('떠나기 전에 할 일을 줄마다 모은다', () => {
  const plans = [
    plan('tour', { category: '투어', date: '2030-01-07', time: '10:00', status: '미예약' }),
    plan('museum', { date: '2030-01-05', time: '16:30', status: '확인 필요' }),
    plan('lunch', { category: '식사', date: '2030-01-05', time: '13:00', status: '예약 불필요' }),
    plan('flight', { category: '항공', date: '2030-01-04', time: '08:00', status: '예약됨' }),
    plan('hotel', { category: '숙소', date: '2030-01-04', endDate: '2030-01-06', status: '미예약' }),
  ];
  const checks = [
    { id: 'c3', group: '전자기기', title: '보조 배터리', done: false, createdAt: 3 },
    { id: 'c1', group: '필수', title: '여권', done: true, createdAt: 1 },
    { id: 'c2', group: '기타', title: '우산', done: false, createdAt: 2 },
    { id: 'c4', group: '필수', title: '비자 달러', done: false, createdAt: 4 },
  ];
  const lists = readinessLists(trip, plans, checks);
  assert.deepEqual(lists.booking.map(({ id }) => id), ['hotel', 'museum', 'tour']);
  assert.deepEqual(lists.nights, [{ from: '2030-01-06', until: '2030-01-08', nights: 2 }]);
  assert.deepEqual(lists.stays.map(({ item, nights }) => [item.id, nights]), [['hotel', 2]]);
  assert.deepEqual(lists.checks.map(({ group, items }) => [group, items.map(({ id }) => id)]), [['필수', ['c4']], ['전자기기', ['c3']], ['기타', ['c2']]]);
  // 줄에 보이는 숫자와 같습니다.
  const counts = readiness(trip, plans, checks);
  assert.deepEqual([counts.booking, counts.nights, counts.unbooked, counts.checks], [3, 2, 2, 3]);
  // 같은 밤에 예약된 숙소가 있으면 그 밤은 빼고 셉니다.
  const stay = (id, date, endDate, status) => plan(id, { category: '숙소', date, endDate, status });
  const overlap = readinessLists(trip, [stay('a', '2030-01-04', '2030-01-08', '미예약'), stay('b', '2030-01-04', '2030-01-06', '예약됨'), stay('c', '2030-01-06', '2030-01-07', '예약 불필요')], []);
  assert.deepEqual(overlap.stays.map(({ item, nights }) => [item.id, nights]), [['a', 1]]);
  assert.deepEqual([overlap.nights, overlap.checks], [[], []]);
});
test('다가오는 예약은 항공·숙소만, 지난 것은 빼고 날짜순', () => {
  const plans = [plan('b', { category: '숙소', date: '2030-01-04', endDate: '2030-01-05' }), plan('a', { category: '항공', date: '2030-01-08' }), plan('old', { category: '항공', date: '2030-01-04' }), plan('x')];
  assert.deepEqual(upcomingBookings(plans, '2030-01-05').map(({ id }) => id), ['b', 'a']);
});
test('날씨는 예보 범위 안의 아는 도시만', () => {
  const plans = [plan('a', { date: '2030-01-04', city: '카이로' }), plan('b', { city: '룩소르' }), plan('c', { date: '2030-01-06', city: '모르는 곳' })];
  const days = (today) => weatherDays(tripPhase(trip, plans, today), plans, today);
  assert.deepEqual(days('2029-12-19'), []);
  assert.deepEqual(days('2029-12-20'), [{ date: '2030-01-04', city: '카이로' }]);
  assert.deepEqual(days('2030-01-04').map(({ city }) => city), ['카이로', '룩소르']);
  assert.deepEqual(days('2030-01-05').map(({ city }) => city), ['룩소르']);
  assert.deepEqual(days('2030-01-09'), []);
  assert.deepEqual(cityNames(['2030-01-04', '2030-01-05'], plans), ['카이로', '룩소르']);
  assert.match(weatherUrl('룩소르'), /latitude=25\.7&longitude=32\.6&/);
});
test('예보 응답을 읽고, 이상하면 null', () => {
  const data = { daily: { time: ['2030-01-04', '2030-01-05'], weather_code: [0, 61], temperature_2m_max: [20.6, 19], temperature_2m_min: [9.4, null] } };
  assert.deepEqual(readForecast(data, '2030-01-04'), { label: '맑음', high: 21, low: 9 });
  for (const [value, date] of [[data, '2030-01-05'], [data, '2030-01-06'], [null, '2030-01-04'], [{ daily: {} }, '2030-01-04']]) assert.equal(readForecast(value, date), null);
  assert.deepEqual([0, 3, 45, 61, 75, 81, 95].map(skyLabel), ['맑음', '구름', '안개', '비', '눈', '비', '뇌우']);
});

test('도착 날짜 없이 도착 시각이 더 이른 이동은 시차가 있는 같은 날이라 다음 날까지 «지금» 이 되지 않는다', () => {
  const flight = [plan('비행', { category: '항공', time: '10:00', endTime: '08:00' })];
  assert.equal(nowAndNext(flight, '2030-01-05', '11:00').current?.title, '비행');
  assert.equal(nowAndNext(flight, '2030-01-06', '01:00').current, null);
});

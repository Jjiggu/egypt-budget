import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlan } from '../js/model.js';
import * as logic from '../js/logic/plan.js';

let seq = 0;
const plan = (extra) => {
  const { item, errors } = normalizePlan({ id: `t${++seq}`, date: '2030-01-04', category: '관광', title: '예시', createdAt: seq, ...extra });
  assert.deepEqual(errors, {});
  return item;
};
const trip = { startDate: '2030-01-04', endDate: '2030-01-08' };
const rates = { EGP: 25, USD: 1300 };
const ids = (items) => items.map(({ id }) => id);

test('이어지는 일정, 시각순, 시각 없는 일정 순서', () => {
  const plans = [
    plan({ id: 'none', date: '2030-01-05' }), plan({ id: 'late', date: '2030-01-05', time: '18:00' }), plan({ id: 'early', date: '2030-01-05', time: '09:00' }),
    plan({ id: 'hotel', category: '숙소', endDate: '2030-01-06' }), plan({ id: 'train', category: '이동', time: '21:00', endDate: '2030-01-05', endTime: '10:00' }),
  ];
  assert.deepEqual(ids(logic.itemsOn(plans, '2030-01-05')), ['hotel', 'early', 'train', 'late', 'none']);
  assert.equal(logic.stageOn(plans[3], '2030-01-05'), 'middle');
  assert.equal(logic.stageOn(plans[0], '2030-01-05'), null);
});

test('처음 여는 날: 지정한 날, 오늘, 전체', () => {
  const dates = ['2030-01-04', '2030-01-05'];
  assert.equal(logic.initialDate(dates, '2030-01-05', '2030-01-04'), '2030-01-04');
  assert.equal(logic.initialDate(dates, '2030-01-05', '2031-01-01'), '2030-01-05');
  assert.equal(logic.initialDate(dates, '2029-12-01'), null);
});

test('시각 없는 일정만 createdAt 으로 자리를 바꾼다', () => {
  let plans = ['a', 'b', 'c'].map((id) => plan({ id, createdAt: 5 }));
  plans.push(plan({ id: 'timed', time: '10:00', createdAt: 5 }));
  const move = (id, step) => { const changed = logic.moveUntimed(plans, '2030-01-04', id, step); plans = plans.map((item) => changed.find((next) => next.id === item.id) || item); return ids(logic.untimedOn(plans, '2030-01-04')); };
  assert.deepEqual(move('c', -1), ['a', 'c', 'b']);
  assert.deepEqual(move('a', 1), ['c', 'a', 'b']);
  assert.deepEqual(logic.moveUntimed(plans, '2030-01-04', 'c', -1), []);
  assert.deepEqual(logic.moveUntimed(plans, '2030-01-04', 'timed', 1), []);
});

const centers = logic.cityCenters([{ city: '카이로', lat: 30, lng: 31 }, { city: '카이로', lat: 30.2, lng: 31.4 }, { city: '아부심벨', lat: 22.3, lng: 31.6 }, { city: '룩소르', lat: 25.7, lng: 32.6 }]);

test('도시 중심은 장소 좌표의 평균', () => {
  assert.deepEqual([...centers.keys()], ['카이로', '아부심벨', '룩소르']);
  assert.ok(Math.abs(centers.get('카이로').lat - 30.1) < 1e-9 && Math.abs(centers.get('카이로').lng - 31.2) < 1e-9);
});

test('좌표가 없으면 도시 중심에 대략 핀, 같은 도시는 하나로 묶는다', () => {
  const items = [
    plan({ id: 'hotel', category: '숙소', city: '카이로' }), plan({ id: 'exact', city: '카이로', lat: 30.05, lng: 31.23 }), plan({ id: 'tour', category: '투어', city: '카이로' }),
    plan({ id: 'fly', category: '항공', from: '카이로', to: '아부 심벨 공항' }), plan({ id: 'none' }),
  ];
  const { points, pinOf, fit } = logic.dayPins(items, centers);
  assert.deepEqual(points.map(({ id, label, rough }) => [id, label, rough]), [['city:카이로', '1', true], ['exact', '2', false], ['city:아부심벨', '3', true]]);
  assert.deepEqual([...pinOf].map(([id, pin]) => [id, pin.label]), [['hotel', '1'], ['exact', '2'], ['tour', '1'], ['fly', '3']]);
  assert.deepEqual(ids(fit), ['exact']); // 정확한 핀이 있으면 그것에 맞춥니다
  assert.deepEqual(ids(logic.dayPins([items[0], items[3]], centers).fit), ['city:카이로', 'city:아부심벨']);
  assert.equal(items[0].lat, null);
});

test('이집트 밖 도시는 그리지 않고, 도착지가 없을 때만 출발지를 본다', () => {
  const pins = (extra) => ids(logic.dayPins([plan({ category: '항공', ...extra })], centers).points);
  assert.deepEqual(pins({ from: '인천', to: '아부다비', city: '아부다비' }), []);
  assert.deepEqual(pins({ from: '카이로', to: '인천', city: '인천' }), []);
  assert.deepEqual(pins({ from: '룩소르역' }), ['city:룩소르']);
  assert.deepEqual(pins({ city: '룩소르' }), ['city:룩소르']);
  assert.deepEqual(ids(logic.dayPins([plan({ id: 'far', lat: 37.46, lng: 126.44 }), plan({ city: '카이로' })], centers).fit), ['city:카이로']);
});

test('전체 보기의 도시도 좌표가 없으면 중심을 쓴다', () => {
  const [stop, away] = logic.cityStops(['2030-01-04', '2030-01-05'], [plan({ city: '룩소르' }), plan({ date: '2030-01-05', city: '인천' })], centers);
  assert.deepEqual([stop.point, stop.rough, away.point], [{ lat: 25.7, lng: 32.6 }, true, null]);
});

test('거리와 표기', () => {
  assert.equal(Math.round(logic.distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })), 111);
  assert.deepEqual([0.001, 0.354, 0.999, 1.24, 9.96, 1234].map(logic.formatDistance), ['10m', '350m', '1.0km', '1.2km', '10km', '1,234km']);
});

test('예상 비용은 시작일에 한 번, 모르는 값은 미정', () => {
  const plans = [plan({ endDate: '2030-01-06', category: '숙소', currency: 'USD', amount: 100 }), plan({ amount: 10 }), plan({})];
  assert.deepEqual(logic.estimateOn(plans, rates, '2030-01-04'), { won: 130250, priced: 2, undecided: 1 });
  assert.deepEqual(logic.estimateOn(plans, rates, '2030-01-05'), { won: 0, priced: 0, undecided: 0 });
  assert.deepEqual(logic.spentOn([{ date: '2030-01-04', won: 10 }, { date: '2030-01-05', won: 5 }], '2030-01-04'), { won: 10, count: 1 });
});

test('숙소 없는 밤: 체크아웃 날·마지막 날 제외, 밤새 가는 이동은 숙소로 봄', () => {
  const hotel = plan({ category: '숙소', endDate: '2030-01-06' });
  assert.deepEqual(logic.nightsWithoutLodging(trip, [hotel]), ['2030-01-06', '2030-01-07']);
  assert.deepEqual(logic.nightsWithoutLodging(trip, [hotel, plan({ category: '이동', date: '2030-01-06', endDate: '2030-01-07' })]), ['2030-01-07']);
    assert.deepEqual(logic.nightsWithoutLodging(trip, [hotel, plan({ date: '2030-01-06', endDate: '2030-01-08' })]), ['2030-01-06', '2030-01-07']);
  assert.deepEqual(logic.groupNights(['2030-01-04', '2030-01-06', '2030-01-07']), [{ from: '2030-01-04', until: '2030-01-05', nights: 1 }, { from: '2030-01-06', until: '2030-01-08', nights: 2 }]);
});

test('시간 겹침: 맞닿으면 아니고, 숙소는 빼고, 같은 시작은 겹침', () => {
  const pairs = (...items) => logic.overlapsOn(items, '2030-01-04').length;
  assert.equal(pairs(plan({ time: '09:00', endTime: '11:00' }), plan({ time: '11:00' })), 0);
  assert.equal(pairs(plan({ time: '09:00', endTime: '11:00' }), plan({ time: '10:00' })), 1);
  assert.equal(pairs(plan({ time: '09:00' }), plan({ time: '09:00' })), 1);
  assert.equal(pairs(plan({ time: '09:00' }), plan({})), 0);
  assert.equal(pairs(plan({ category: '숙소', time: '09:00', endDate: '2030-01-05' }), plan({ time: '09:00' })), 0);
  assert.equal(pairs(plan({ category: '이동', date: '2030-01-03', time: '22:00', endDate: '2030-01-04', endTime: '07:00' }), plan({ time: '06:00' })), 1);
});

test('놓친 것 모으기', () => {
  const plans = [plan({ status: '예약됨', time: '09:00' }), plan({ status: '확인 필요', time: '09:00' }), plan({ status: '예약 불필요' })];
  const issues = logic.findIssues(trip, plans);
  assert.deepEqual([issues.booking.length, issues.nights.length, issues.overlaps.length, issues.count], [1, 1, 1, 3]);
  assert.equal(logic.findIssues(trip, []).count, 0);
});

test('도시 이동은 밤을 보내는 곳 기준', () => {
  const plans = [
    plan({ category: '숙소', city: '카이로', endDate: '2030-01-06', lat: 30, lng: 31 }), plan({ date: '2030-01-05', city: '기자', lat: 29.9, lng: 31.1 }),
    plan({ category: '이동', date: '2030-01-06', endDate: '2030-01-07', city: '룩소르' }),
  ];
  const stops = logic.cityStops(['2030-01-04', '2030-01-05', '2030-01-06', '2030-01-07', '2030-01-08'], plans);
  assert.deepEqual(stops.map(({ city, dates }) => [city, dates.length]), [['카이로', 2], ['룩소르', 3]]);
  assert.deepEqual([stops[0].point, stops[1].point], [{ lat: 30, lng: 31 }, null]);
  assert.equal(logic.dayRange(stops[1].dates, '2030-01-04'), '3–5일차');
  assert.deepEqual(logic.citiesOn(plans, '2030-01-05'), ['카이로', '기자']);
});

test('좌표와 지도 링크 읽기', () => {
  const same = (value, lat, lng) => assert.deepEqual(logic.parsePoint(value), { lat, lng }, value);
  same('30.04, 31.23', 30.04, 31.23);
  same('(-30.5,31)', -30.5, 31);
  same('https://www.google.com/maps/place/X/@30.1,31.1,17z/data=!3m1!4b1!8m2!3d30.0444!4d31.2357', 30.0444, 31.2357);
  same('https://www.google.com/maps/@30.1,31.1,17z', 30.1, 31.1);
  same('https://maps.google.com/?q=30.1%2C31.1', 30.1, 31.1);
  same('https://www.google.com/maps/search/?api=1&query=30.1,31.1', 30.1, 31.1);
  same('https://www.google.com/maps/search/30.1,+31.1', 30.1, 31.1);
  same('https://www.openstreetmap.org/?mlat=30.1&mlon=31.1#map=15/1/2', 30.1, 31.1);
  for (const value of ['', '예시 거리 1', '95, 31', '30.04', 'https://maps.app.goo.gl/abc', 'https://example.com/%E0%A4%A']) assert.equal(logic.parsePoint(value), null, value);
});

test('장소 찾기와 가까운 도시', () => {
  const places = [{ name: '예시 신전', nameEn: 'Sample Temple', city: '룩소르', lat: 25.7, lng: 32.6 }, { name: '신전 박물관', nameEn: 'Museum', city: '카이로', lat: 30, lng: 31.2 }];
  assert.deepEqual(logic.searchPlaces(places, '신전').map(({ city }) => city), ['카이로', '룩소르']);
  assert.equal(logic.searchPlaces(places, 'sampletem')[0].city, '룩소르');
  assert.deepEqual(logic.searchPlaces(places, ' '), []);
  assert.equal(logic.nearestCity({ lat: 30.01, lng: 31.2 }, places), '카이로');
  assert.equal(logic.nearestCity({ lat: 0, lng: 0 }, places), '');
});

test('온라인 장소 찾기(Photon)', () => {
  assert.equal(logic.onlineQuery('Abu Simbel'), 'https://photon.komoot.io/api/?bbox=24.6,21.7,37.1,31.8&limit=5&lang=en&q=Abu%20Simbel');
  for (const value of ['', ' ab ', '카르나크', 'Karnak 신전', null]) assert.equal(logic.onlineQuery(value), null, value);
  const places = [{ name: '예시 신전', nameEn: 'Sample Temple', city: '룩소르', lat: 25.7188, lng: 32.6573 }];
  const json = { features: [
    { geometry: { coordinates: [32.6594, 25.7294] }, properties: { name: 'Karnak', osm_value: 'hotel', city: 'New Karnak' } },
    { geometry: { coordinates: [29.9045, 31.2048] }, properties: { name: 'Karnak Hotel', osm_value: 'guest_house', city: 'Alexandria' } },
    { geometry: { coordinates: [31.4175, 26.9934] }, properties: { name: 'Karnak', osm_value: 'pedestrian_way' } },
    { geometry: { coordinates: [31.2, 30] }, properties: { osm_value: 'park' } },
  ] };
  assert.deepEqual(logic.fromPhoton(json, places), [
    { name: 'Karnak', nameEn: 'Karnak', city: '룩소르', kind: '숙소', lat: 25.7294, lng: 32.6594 },
    { name: 'Karnak Hotel', nameEn: 'Karnak Hotel', city: 'Alexandria', kind: '숙소', lat: 31.2048, lng: 29.9045 },
    { name: 'Karnak', nameEn: 'Karnak', city: '', kind: 'pedestrian way', lat: 26.9934, lng: 31.4175 },
  ]);
  assert.deepEqual(logic.fromPhoton({}, places), []);
});

test('등록 시트 값 정리', () => {
  const base = { category: '이동', title: '', from: '예시역', to: '룩소르 역', vehicle: '1', city: '', date: '2030-01-04', endDate: '', time: '21:00', endTime: '06:00' };
  assert.equal(logic.arrivalDate(base), '2030-01-05');
  assert.equal(logic.arrivalDate({ ...base, endTime: '23:00' }), '');
  const move = logic.planFromForm({ ...base, endDate: '2030-01-05' }, ['룩소르']);
  assert.deepEqual([move.errors, move.input.title, move.input.city], [{}, '예시역 → 룩소르 역', '룩소르']);
  assert.ok(logic.planFromForm({ ...base, from: '', to: '' }).errors.to);
  const sight = logic.planFromForm({ ...base, category: '관광' });
  assert.deepEqual([sight.input.from, Object.keys(sight.errors)], ['', ['endTime']]);
  assert.deepEqual(Object.keys(logic.planFromForm({ ...base, category: '숙소' }).errors), ['endDate']);
});

test('자동으로 채운 도착 날짜는 시각을 고치면 다시 계산하고, 직접 고른 날은 지킨다', () => {
  const trip = { date: '2030-01-04', time: '10:00', endTime: '08:00', endDate: '', auto: true };
  assert.equal(logic.arrivalDate(trip), '2030-01-05');
  assert.equal(logic.arrivalDate({ ...trip, endDate: '2030-01-05', endTime: '13:00' }), '');
  assert.equal(logic.arrivalDate({ ...trip, endDate: '2030-01-05', date: '2030-01-06' }), '2030-01-07');
  assert.equal(logic.arrivalDate({ ...trip, endDate: '2030-01-06', endTime: '13:00', auto: false }), '2030-01-06');
  // 시차 때문에 같은 날 더 이른 시각에 도착하는 국제선
  assert.equal(logic.arrivalDate({ ...trip, endDate: '2030-01-04', auto: false }), '2030-01-04');
});

test('시차로 같은 날 이르게 도착하는 이동은 저장되고, 다시 열어도 같은 날이다', () => {
  const values = { category: '항공', title: '', from: '가', to: '나', vehicle: '', date: '2030-01-04', endDate: '2030-01-04', time: '10:00', endTime: '08:00' };
  assert.deepEqual(logic.planFromForm(values).errors, {});
  const saved = plan({ category: '항공', time: '10:00', endTime: '08:00', endDate: '2030-01-04' });
  assert.equal(saved.endDate, null);
  assert.deepEqual(logic.openedArrival(saved), { endDate: '2030-01-04', auto: false });
  assert.deepEqual(logic.openedArrival({ ...saved, endDate: '2030-01-05' }), { endDate: '2030-01-05', auto: true });
  assert.deepEqual(logic.openedArrival({ ...saved, endDate: '2030-01-06' }), { endDate: '2030-01-06', auto: false });
  assert.deepEqual(logic.openedArrival(plan({ category: '이동', time: '10:00', endTime: '12:00' })), { endDate: '', auto: true });
  // 같은 날 도착이니 그날 밤을 보낸 것도, 그날 내내 이동한 것도 아닙니다.
  assert.deepEqual(logic.nightsWithoutLodging({ startDate: '2030-01-04', endDate: '2030-01-05' }, [saved]), ['2030-01-04']);
  assert.equal(logic.overlapsOn([saved, plan({ time: '20:00' })], '2030-01-04').length, 0);
});

test('자동으로 만든 이동 제목은 구간을 고치면 다시 만든다', () => {
  const saved = plan({ category: '이동', title: '카이로 → 룩소르', from: '카이로', to: '룩소르' });
  assert.equal(logic.titleToEdit(saved), '');
  assert.equal(logic.planFromForm({ ...saved, title: logic.titleToEdit(saved), to: '아스완' }).input.title, '카이로 → 아스완');
  assert.equal(logic.titleToEdit({ ...saved, title: '야간열차' }), '야간열차');
  assert.equal(logic.titleToEdit({ ...saved, category: '관광' }), '카이로 → 룩소르');
});

test('예상 비용은 지출과 같은 방법으로 읽는다', () => {
  const amountOf = (amount) => logic.planFromForm({ category: '관광', title: '예시', date: '2030-01-04', endDate: '', time: '', endTime: '', amount });
  assert.deepEqual(['12,50', '1,234.5', '1,234', '', ' '].map((value) => amountOf(value).input.amount), [12.5, 1234.5, 1234, null, null]);
  assert.deepEqual(Object.keys(amountOf('약 천원').errors), ['amount']);
});

test('장소를 바꿔 고르면 자동으로 넣은 요금만 따라 바뀐다', () => {
  const paid = { price: { amount: 700, currency: 'EGP' } }, free = { price: null };
  const first = logic.priceForPlace({ amount: '', currency: 'KRW' }, null, paid);
  assert.deepEqual(first, { amount: '700', currency: 'EGP', auto: { amount: '700', currency: 'EGP' } });
  assert.deepEqual(logic.priceForPlace(first, first.auto, free), { amount: '', currency: 'EGP', auto: null });
  assert.deepEqual(logic.priceForPlace({ amount: '650', currency: 'EGP' }, first.auto, free), { amount: '650', currency: 'EGP', auto: null });
  assert.equal(logic.priceForPlace({ amount: '700', currency: 'USD' }, first.auto, paid).currency, 'USD');
});

test('제목에 장소 이름이 남아 있을 때만 그 장소로 본다', () => {
  const place = { name: '이집트 박물관' };
  assert.deepEqual(['이집트 박물관', '이집트박물관 오전', '예시 식당', ''].map((title) => logic.titleKeepsPlace(title, place)), [true, true, false, false]);
});

test('일정이 그대로여도 날짜가 바뀌면 다시 그린다', () => {
  const state = { trip: {}, plans: [], expenses: [] };
  assert.equal(logic.needsRedraw({ ...state, today: '2030-01-04' }, { ...state, sync: {}, today: '2030-01-04' }), false);
  assert.equal(logic.needsRedraw({ ...state, today: '2030-01-04' }, { ...state, today: '2030-01-05' }), true);
  assert.equal(logic.needsRedraw({ ...state, today: '2030-01-04' }, { ...state, plans: [], today: '2030-01-04' }), true);
});

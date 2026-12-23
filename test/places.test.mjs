import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CITIES, KINDS, PLACES } from '../js/data/places.js';
import { GUIDE, PHRASES } from '../js/data/guide.js';
import { DEFAULT_TRIP, isDate, isWebLink, normalizePlan } from '../js/model.js';
import { durationText, filterPlaces, planDefaults, plannedDays, plannedText, shortDate } from '../js/logic/places.js';

// [남, 북, 서, 동]. 아스완은 콤옴보·에드푸까지, 바하리야는 백사막까지 담습니다.
const BOX = { 카이로: [29.95, 30.15, 31.2, 31.4], 기자: [29.75, 30.05, 31.1, 31.3], 바하리야: [27, 28.5, 28, 29], 룩소르: [25.65, 25.8, 32.55, 32.7], 아스완: [23.9, 25.05, 32.8, 33], 아부심벨: [22.3, 22.4, 31.55, 31.7] };
const ids = (places) => places.map(({ id }) => id);

test('장소 자료: 필수 값, 도시 범위, 출처', () => {
  assert.equal(new Set(ids(PLACES)).size, PLACES.length);
  assert.ok(PLACES.length >= 30 && PLACES.length <= 45);
  const drawings = readFileSync(new URL('../js/views/places.js', import.meta.url), 'utf8');
  for (const place of PLACES) {
    const [south, north, west, east] = BOX[place.city];
    assert.ok(place.lat > south && place.lat < north && place.lng > west && place.lng < east, `${place.id} 좌표`);
    assert.ok(CITIES.includes(place.city) && KINDS.includes(place.kind) && place.name && place.nameEn && place.summary, place.id);
    assert.ok(drawings.includes(`\n  ${place.art}: [`), `${place.id} 그림`);
    assert.ok(isDate(place.checkedOn) && place.sources.length && place.sources.every(({ label, url }) => label && isWebLink(url)), `${place.id} 출처`);
    assert.ok(place.price === null || (place.price.amount > 0 && place.price.currency === 'EGP'), `${place.id} 요금`);
    // 요금이나 시간이 있으면 공식 출처가 있거나 비공식이라고 표시돼 있어야 합니다.
    if (place.price) assert.equal(place.official, place.sources.some(({ url }) => url.startsWith('https://egymonuments.gov.eg/')), `${place.id} 공식 여부`);
    assert.deepEqual(normalizePlan({ id: 'x', ...planDefaults(place, '2030-01-05') }).errors, {}, place.id);
  }
});

test('여행 정보 자료: 항목마다 출처, 전화번호 모양', () => {
  for (const { id, items } of GUIDE) for (const item of items) {
    assert.ok(item.sources.length && item.sources.every(({ url }) => isWebLink(url)), `${id} ${item.title}`);
    for (const [, number] of item.calls || []) assert.match(number.replace(/\s/g, ''), /^(\+\d{10,13}|\d{3,5})$/);
  }
  for (const { list } of PHRASES) for (const [, , arabic] of list) assert.match(arabic, /^[\u0600-\u06ff\s]+$/);
});

test('찾기: 한글·영어·띄어쓰기, 도시와 종류, 저장한 곳', () => {
  assert.deepEqual(ids(filterPlaces(PLACES, { query: 'abu simbel' })), ['abu-simbel']);
  assert.deepEqual(ids(filterPlaces(PLACES, { query: '왕가의계곡', city: '룩소르' })), ['valley-of-the-kings', 'valley-of-the-queens'].filter((id) => ids(filterPlaces(PLACES, { query: '왕가의 계곡' })).includes(id)));
  assert.deepEqual(ids(filterPlaces(PLACES, { query: '룩소르 박물관', kind: '박물관' })), ['luxor-museum', 'mummification-museum']);
  assert.deepEqual(ids(filterPlaces(PLACES, { only: new Set(['karnak']) })), ['karnak']);
  assert.equal(filterPlaces(PLACES, { query: '없는곳' }).length, 0);
  assert.equal(filterPlaces(PLACES).length, PLACES.length);
});

test('일정에 있는 날과 표시 글', () => {
  const plans = [{ placeId: 'karnak', date: '2030-01-06', endDate: '2030-01-07' }, { placeId: 'karnak', date: '2030-01-04', endDate: null }, { placeId: null, date: '2030-01-05', endDate: null }];
  const found = plannedDays({ ...DEFAULT_TRIP, startDate: '2030-01-04', endDate: '2030-01-08' }, plans);
  assert.deepEqual([...found], [['karnak', [1, 3, 4]]]);
  assert.equal(plannedText(found.get('karnak')), '1·3·4일차에 있음');
  assert.equal(plannedText(undefined), '');
  assert.equal(durationText(90), '약 1시간 30분');
  assert.equal(durationText(40), '약 40분');
  assert.equal(durationText(null), '현장 확인');
  assert.equal(shortDate('2030-01-05'), '2030. 1. 5.');
});

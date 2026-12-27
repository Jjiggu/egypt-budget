import test from 'node:test';
import assert from 'node:assert/strict';
import { CHECK_GROUPS, dayLabel, normalizeCheck, normalizeExpense, normalizePlan, normalizeTrip, toWon, tripDates } from '../js/model.js';

const planErrors = (extra) => Object.keys(normalizePlan({ id: 'x', date: '2030-01-04', category: '관광', title: '예시', ...extra }).errors);
const expense = (extra) => normalizeExpense({ id: 'x', date: '2030-01-04', category: '식비', currency: 'EGP', amount: 100, rate: 24.8, ...extra });

test('일정은 날짜·종류·제목이면 되고 빈 금액은 null', () => {
  const { item, errors } = normalizePlan({ id: 'x', date: '2030-01-04', category: '관광', title: ' 예시 ', amount: '' });
  assert.deepEqual(errors, {});
  assert.deepEqual([item.title, item.amount, item.status, item.lat], ['예시', null, '미예약', null]);
});
test('일정의 낼 수단은 현금·카드만, 나머지는 정하지 않은 것', () => {
  const method = (value) => normalizePlan({ id: 'x', date: '2030-01-04', category: '숙소', title: '예시', method: value }).item.method;
  assert.deepEqual(['현금', '카드', '', null, '계좌이체', undefined].map(method), ['현금', '카드', null, null, null, null]);
});
test('일정의 잘못된 값은 칸별 오류', () => {
  assert.deepEqual(planErrors({ date: '2030-02-30' }), ['date']);
  assert.deepEqual(planErrors({ endDate: '2030-01-03' }), ['endDate']);
  assert.deepEqual(planErrors({ link: 'javascript:alert(1)' }), ['link']);
  assert.deepEqual(planErrors({ amount: 1.5, currency: 'KRW' }), ['amount']);
  assert.deepEqual(planErrors({ amount: 1.15, currency: 'USD' }), []);
  assert.deepEqual(planErrors({ lat: 91, lng: 0 }), ['place']);
});
test('지출은 기록 당시 환율로 원화를 고정한다', () => {
  assert.equal(expense({}).item.won, 2480);
  assert.equal(expense({ won: 3000 }).item.won, 3000);
  assert.deepEqual([expense({ currency: 'KRW', amount: 500000 }).item.won, expense({ currency: 'KRW', amount: 500000 }).item.rate], [500000, null]);
  assert.equal(expense({ currency: 'USD', amount: 33, rate: 1338 }).item.won, 44154);
  assert.deepEqual(Object.keys(expense({ amount: 0 }).errors), ['amount']);
  assert.deepEqual(Object.keys(expense({ amount: 0.01, rate: 1 }).errors), ['amount']);
});
test('여행 설정과 체크 항목 검증', () => {
  assert.deepEqual(Object.keys(normalizeTrip({ startDate: '2030-01-05', endDate: '2030-01-04' }).errors), ['endDate']);
  assert.deepEqual(normalizeTrip({}).item.rates, { EGP: 24.8, USD: 1338 });
  assert.deepEqual(Object.keys(normalizeCheck({ id: 'x', title: ' ' }).errors), ['title']);
});
test('준비물 묶음: 옛 이름 짐은 생활용품, 모르는 이름은 기타', () => {
  const group = (value) => normalizeCheck({ id: 'x', title: '예시', group: value }).item.group;
  assert.deepEqual(CHECK_GROUPS.map(group), CHECK_GROUPS);
  assert.deepEqual(['짐', '없는 묶음', undefined].map(group), ['생활용품', '기타', '기타']);
});
test('원화 환산과 여행 날짜', () => {
  assert.deepEqual([toWon(200, 'EGP', { EGP: 24.8 }), toWon(null, 'EGP', {}), toWon(5, 'KRW', {})], [4960, null, 5]);
  const trip = { startDate: '2030-01-04', endDate: '2030-01-05' };
  assert.deepEqual(tripDates(trip, [{ date: '2030-01-06' }]), ['2030-01-04', '2030-01-05', '2030-01-06']);
  assert.deepEqual(tripDates(trip, [{ date: '2090-01-06' }]), ['2030-01-04', '2030-01-05']);
  assert.deepEqual(tripDates({}, []), []);
  assert.deepEqual(dayLabel('2030-01-05', '2030-01-04'), { day: 2, short: '1.5', weekday: '토' });
});

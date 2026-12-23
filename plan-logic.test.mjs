import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayLabel, estimateTotal, initialDate, itemsOn, needsBooking, nightsWithoutLodging,
  normalizePlan, spentOn, spentOutside, stageOn, tripDates,
} from './plan-logic.js';

const plan = (id, date, extra = {}) => {
  const { item, errors } = normalizePlan({ id, date, category: '관광', title: `예시 ${id}`, ...extra });
  assert.deepEqual(errors, {});
  return item;
};
const errorsOf = (extra) => Object.keys(normalizePlan({ id: 'x', date: '2030-01-04', category: '관광', title: '예시', ...extra }).errors);

test('날짜·종류·제목만으로 등록되고 빈 금액은 0 이 아니라 null', () => {
  assert.deepEqual(plan('a', '2030-01-04', { title: '  예시 신전 ', amount: '' }), {
    id: 'a', date: '2030-01-04', endDate: null, time: null, category: '관광', title: '예시 신전', place: '',
    status: '미예약', currency: 'EGP', amount: null, note: '', link: '', createdAt: 0,
  });
  assert.equal(plan('a', '2030-01-04', { amount: '0' }).amount, 0);
  assert.equal(plan('a', '2030-01-04', { endDate: '2030-01-04' }).endDate, null);
});

test('잘못된 입력은 해당 칸의 오류로 돌려준다', () => {
  assert.deepEqual(errorsOf({ date: '', category: '', title: ' ' }), ['date', 'category', 'title']);
  assert.deepEqual(errorsOf({ date: '2030-02-30' }), ['date']);
  assert.deepEqual(errorsOf({ endDate: '2030-01-03' }), ['endDate']);
  assert.deepEqual(errorsOf({ endDate: '2030-04-04' }), []);
  assert.deepEqual(errorsOf({ endDate: '2030-04-05' }), ['endDate']);
  assert.deepEqual(errorsOf({ time: '24:00' }), ['time']);
  assert.deepEqual(errorsOf({ status: '취소' }), ['status']);
  assert.deepEqual(errorsOf({ currency: 'USD' }), ['currency']);
  assert.deepEqual(errorsOf({ title: '가'.repeat(81) }), ['title']);
});

test('금액은 0 이상 1조 이하, EGP 는 둘째 자리·KRW 는 정수까지', () => {
  for (const amount of [-1, 'abc', 1e12 + 1, 0.001]) assert.deepEqual(errorsOf({ amount }), ['amount']);
  assert.deepEqual(errorsOf({ amount: 1.5, currency: 'KRW' }), ['amount']);
  assert.deepEqual(errorsOf({ amount: 1.15 }), []);
});

test('링크는 http·https 만 받는다', () => {
  for (const link of ['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com', 'example.com', 'https://']) assert.deepEqual(errorsOf({ link }), ['link']);
  assert.deepEqual(errorsOf({ link: 'https://example.com/booking' }), []);
});

test('여행 날짜는 첫 일정부터 여러 날 일정의 끝까지 이어진다', () => {
  const items = [plan('b', '2030-02-01'), plan('a', '2030-01-30', { endDate: '2030-02-02' })];
  assert.deepEqual(tripDates(items), ['2030-01-30', '2030-01-31', '2030-02-01', '2030-02-02']);
  assert.deepEqual(tripDates([]), []);
  assert.deepEqual(tripDates([plan('a', '2030-01-01'), plan('b', '2090-01-01')]), ['2030-01-01', '2090-01-01']);
});

test('여행 중이면 오늘, 아니면 첫날을 고른다', () => {
  const dates = ['2030-01-04', '2030-01-05'];
  assert.equal(initialDate(dates, '2030-01-05'), '2030-01-05');
  assert.equal(initialDate(dates, '2030-01-06'), '2030-01-04');
  assert.equal(initialDate([], '2030-01-06'), null);
  assert.deepEqual(dayLabel('2030-01-05', '2030-01-04'), { day: '2일차', date: '1/5(토)' });
});

test('여러 날 일정은 모든 날에 보이고 이어지는 일정·시각순·시각 없음으로 정렬한다', () => {
  const stay = plan('stay', '2030-01-04', { category: '숙소', endDate: '2030-01-06', time: '15:00' });
  const items = [plan('none', '2030-01-05'), plan('late', '2030-01-05', { time: '18:30' }), plan('early', '2030-01-05', { time: '09:00' }), stay];
  assert.deepEqual(itemsOn(items, '2030-01-04').map((item) => item.id), ['stay']);
  assert.deepEqual(itemsOn(items, '2030-01-05').map((item) => item.id), ['stay', 'early', 'late', 'none']);
  assert.deepEqual(itemsOn(items, '2030-01-06').map((item) => item.id), ['stay']);
  assert.deepEqual(['2030-01-04', '2030-01-05', '2030-01-06'].map((date) => stageOn(stay, date)), ['start', 'middle', 'end']);
});

test('예상 비용은 시작일에 한 번만 세고 실제 지출과 섞지 않는다', () => {
  const items = [
    plan('stay', '2030-01-04', { category: '숙소', endDate: '2030-01-06', amount: 300000, currency: 'KRW' }),
    plan('ticket', '2030-01-05', { amount: 540.5 }), plan('meal', '2030-01-05'),
  ];
  const expenses = [
    { id: '1', date: '2030-01-05', category: '식비', note: '', currency: 'EGP', amount: 100, rate: 20, won: 2000, createdAt: 1 },
    { id: '2', date: '2030-01-05', category: '교통', note: '', currency: 'KRW', amount: 5000, rate: null, won: 5000, createdAt: 2 },
    { id: '3', date: '2030-01-06', category: '기타', note: '', currency: 'KRW', amount: 700, rate: null, won: 700, createdAt: 3 },
  ];
  assert.deepEqual(estimateTotal(items, 24.8, '2030-01-04'), { won: 300000, priced: 1, undecided: 0 });
  assert.deepEqual(estimateTotal(items, 24.8, '2030-01-05'), { won: 13404, priced: 1, undecided: 1 });
  assert.deepEqual(estimateTotal(items, 24.8, '2030-01-06'), { won: 0, priced: 0, undecided: 0 });
  assert.deepEqual(estimateTotal(items, 24.8), { won: 313404, priced: 2, undecided: 1 });
  assert.deepEqual(spentOn(expenses, '2030-01-05'), { won: 7000, count: 2 });
});

test('미예약·확인 필요만 날짜순으로 모은다', () => {
  const items = [plan('c', '2030-01-06', { status: '확인 필요' }), plan('b', '2030-01-05', { status: '예약됨' }), plan('a', '2030-01-04')];
  assert.deepEqual(needsBooking(items).map((item) => item.id), ['a', 'c']);
});

test('체크아웃 날 밤은 숙소가 없고 마지막 날 밤은 세지 않는다', () => {
  const items = [
    plan('go', '2030-01-04', { category: '항공' }), plan('back', '2030-01-09', { category: '항공' }),
    plan('stay', '2030-01-04', { category: '숙소', endDate: '2030-01-06' }), plan('one', '2030-01-07', { category: '숙소' }),
  ];
  assert.deepEqual(nightsWithoutLodging(items), ['2030-01-06', '2030-01-08']);
});

test('예약 불필요는 확인 목록에서 빠진다', () => {
  const items = [plan('a', '2030-01-04', { status: '예약 불필요' }), plan('b', '2030-01-04')];
  assert.deepEqual(needsBooking(items).map(({ id }) => id), ['b']);
});

test('다음 날까지 이어지는 항공·이동·투어의 밤은 숙소가 없어도 된다', () => {
  const end = plan('z', '2030-01-06');
  for (const category of ['항공', '이동', '투어']) {
    assert.deepEqual(nightsWithoutLodging([plan('a', '2030-01-04', { category, endDate: '2030-01-05' }), end]), ['2030-01-05']);
  }
  assert.deepEqual(nightsWithoutLodging([plan('a', '2030-01-04', { category: '이동' }), end]), ['2030-01-04', '2030-01-05']);
});

test('여행 날짜 밖의 지출만 따로 더한다', () => {
  const expenses = [{ date: '2029-12-01', won: 1000 }, { date: '2030-01-04', won: 20 }, { date: '2030-01-09', won: 3 }];
  assert.deepEqual(spentOutside(expenses, ['2030-01-04', '2030-01-05']), { won: 1003, count: 2 });
});

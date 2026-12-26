import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExpense, normalizeExtra } from '../js/model.js';
import { byCategory, byMethod, byPayMethod, dailyTotals, filterExpenses, groupByDate, parseAmount, percentLabel, planBalance, planDefaults, plannedCosts, priceExpense, summarize, toCsv, wonToCurrency } from '../js/logic/money.js';
import { tripPhase } from '../js/logic/home.js';

const rates = { EGP: 24.8, USD: 1338 };
const spend = (id, date, category, won, extra = {}) => ({ id, date, category, note: '', currency: 'KRW', amount: won, rate: null, won, method: '카드', planId: null, createdAt: Number(id), ...extra });
const plan = (id, date, amount, extra = {}) => ({ id, date, time: null, title: `예시 ${id}`, category: '관광', currency: 'EGP', amount, ...extra });
const trip = { startDate: '2030-01-04', endDate: '2030-01-08', budget: 1000000, rates };
const expenses = [
  spend('1', '2029-12-01', '교통', 500000, { planId: 'a' }),
  spend('2', '2030-01-04', '식비', 10416, { currency: 'EGP', amount: 420, rate: 24.8, method: '현금' }),
  spend('3', '2030-01-05', '식비', 30000, { method: null }),
  spend('4', '2030-01-05', '입장료', 9584, { method: '현금' }),
];
const plans = [plan('a', '2030-01-04', 900000, { currency: 'KRW' }), plan('b', '2030-01-07', 100), plan('c', '2030-01-06', 90, { currency: 'USD' }), plan('d', '2030-01-06', null), plan('e', '2030-01-06', 0)];

test('금액 글자를 숫자로 읽는다', () => {
  assert.deepEqual(['500000', '1,234,567', '12.55', '12,55', '.5', ' 33 ', '12.'].map(parseAmount), [500000, 1234567, 12.55, 12.55, 0.5, 33, 12]);
  assert.equal(parseAmount(''), null);
  for (const bad of ['-1', '1e5', '1.2.3', '1,23,4', 'abc', '.']) assert.ok(Number.isNaN(parseAmount(bad)), bad);
});
test('원화 500000, EGP 12.55, USD 33 은 검증을 통과한다', () => {
  const saved = [['500000', 'KRW'], ['12.55', 'EGP'], ['33', 'USD']].map(([raw, currency]) => {
    const amount = parseAmount(raw);
    return normalizeExpense({ id: 'x', date: '2030-01-05', category: '식비', amount, currency, ...priceExpense({ amount, currency, rates }) });
  });
  assert.deepEqual(saved.map(({ errors }) => errors), [{}, {}, {}]);
  assert.deepEqual(saved.map(({ item }) => [item.rate, item.won]), [[null, 500000], [24.8, 311], [1338, 44154]]);
});
test('수정: 금액·통화가 그대로면 기록 당시 환율과 원화를 지킨다', () => {
  const previous = { amount: 100, currency: 'EGP', rate: 20, won: 2005 };
  const price = (extra) => priceExpense({ amount: 100, currency: 'EGP', previous, rates, ...extra });
  assert.deepEqual(price({}), { rate: 20, won: 2005 });
  assert.deepEqual(price({ typedRate: 20 }), { rate: 20, won: 2005 });
  assert.deepEqual(price({ typedRate: 25 }), { rate: 25, won: 2500 });
  assert.deepEqual(price({ amount: 200 }), { rate: 20, won: 4000 });
  assert.deepEqual(price({ amount: 200, typedRate: 24.8 }), { rate: 24.8, won: 4960 });
  assert.deepEqual(price({ currency: 'USD' }), { rate: 1338, won: 133800 });
  assert.deepEqual(price({ currency: 'KRW' }), { rate: null, won: 100 });
});
test('예정: 연결된 지출이 없고 금액이 있는 일정만', () => {
  const { items, won, unknown } = plannedCosts(plans, expenses, rates, '2030-01-05');
  assert.deepEqual(items.map((item) => [item.plan.id, item.won]), [['c', 120420], ['b', 2480]]);
  assert.deepEqual([won, unknown], [122900, 1]);
});
test('예약금을 낸 일정은 잔금이 예정에 남는다', () => {
  const usd = (amount, rate = 1338) => ({ planId: 't', currency: 'USD', amount, won: Math.round(amount * rate) });
  const krw = (won) => ({ planId: 't', currency: 'KRW', amount: won, won });
  const tour = (date, extra) => plan('t', date, 100, { currency: 'USD', category: '투어', ...extra });
  const balance = (paid, date = '2030-01-05', extra) => planBalance(tour(date, extra), paid, rates, '2030-01-05');
  // 같은 통화: 오늘 일정도 남고, 원화는 기록된 원화로, 채울 금액은 달러로 정확히 뺍니다.
  assert.deepEqual(balance([usd(30, 1300)]), { won: 93660, estimateWon: 133800, paidWon: 39000, paidAmount: 30, amount: 70, currency: 'USD' });
  assert.equal(balance([usd(0.1), usd(30.2)]).amount, 69.7);
  // 통화가 섞이면 원화
  assert.deepEqual(balance([usd(30), krw(20000)]), { won: 73660, estimateWon: 133800, paidWon: 60140, paidAmount: null, amount: 73660, currency: 'KRW' });
  // 5%(6,690원) 이하는 다 낸 것, 1원이라도 넘으면 잔금
  assert.equal(balance([krw(127110)]), null);
  assert.equal(balance([krw(127109)]).won, 6691);
  // 더 냈거나, 환율만 달라 달러로는 다 낸 경우
  assert.equal(balance([krw(200000)]), null);
  assert.equal(balance([usd(100, 1200)]), null);
  // 같은 통화의 5% 도 외화로: $95 는 끝, $94.99 는 잔금
  assert.equal(balance([usd(95, 900)]), null);
  assert.deepEqual([balance([usd(94.99, 1500)]).amount, balance([usd(94.99, 1500)]).won], [5.01, 6703]);
  // 지난 일정은 지출이 있으면 끝, 없으면 전액. 여러 날이면 마지막 날까지 잔금 유지
  assert.equal(balance([usd(30)], '2030-01-04'), null);
  assert.equal(balance([usd(30)], '2030-01-03', { endDate: '2030-01-05' }).won, 93660);
  assert.equal(balance([usd(30)], '2030-01-02', { endDate: '2030-01-04' }), null);
  assert.equal(balance([], '2030-01-04').won, 133800);
});
test('잔금은 합계·하루 쓸 돈·지출 시트에 이어진다', () => {
  const tour = plan('t', '2030-01-07', 100, { currency: 'USD', category: '투어' });
  const deposit = spend('1', '2029-12-01', '기타', 40140, { currency: 'USD', amount: 30, rate: 1338, planId: 't' });
  const s = summarize({ trip, plans: [tour], expenses: [deposit] }, '2030-01-05');
  assert.deepEqual([s.spent, s.remaining, s.planned.won, s.afterPlanned, s.perDay], [40140, 959860, 93660, 866200, 216550]);
  assert.deepEqual(planDefaults(tour, [deposit], rates, '2030-01-05'), { planId: 't', amount: 70, currency: 'USD', category: '입장료', note: '예시 t' });
  assert.equal(planDefaults(tour, [deposit], rates, '2030-01-08').amount, null);
  assert.equal(plannedCosts([plan('n', '2030-01-07', null)], [{ ...deposit, planId: 'n' }], rates, '2030-01-05').unknown, 0);
});
test('검토에서 나온 버그: 여러 날 숙소 잔금, 기록 환율, 환율을 바꾼 뒤 잔금', () => {
  const hotel = plan('h', '2030-01-04', 1000000, { currency: 'KRW', category: '숙소', endDate: '2030-01-08' });
  const state = { trip: { ...trip, budget: 2000000 }, plans: [hotel], expenses: [spend('1', '2029-12-01', '숙소', 300000, { planId: 'h' })] };
  const day = (today) => { const s = summarize(state, today); return [s.planned.won, s.perDay]; };
  assert.deepEqual([day('2030-01-04'), day('2030-01-05'), day('2030-01-08'), day('2030-01-09')], [[700000, 200000], [700000, 250000], [700000, 1000000], [0, null]]);
  assert.deepEqual(priceExpense({ amount: 110, currency: 'EGP', previous: { amount: 100, currency: 'EGP', rate: 27.3, won: 2730 }, rates }), { rate: 27.3, won: 3003 });
  const tour = plan('t', '2030-01-07', 100, { currency: 'USD' });
  const left = (amount, rate, now) => planBalance(tour, [{ currency: 'USD', amount, won: amount * rate }], { ...rates, USD: now }, '2030-01-05')?.won;
  assert.deepEqual([left(50, 1338, 1480), left(60, 1480, 930)], [74000, 37200]);
});
test('여행 기간은 홈과 같은 기준: 비어 있으면 등록한 일정의 첫날과 끝날', () => {
  const state = { trip: { ...trip, startDate: null, endDate: null }, plans: [plan('a', '2030-01-04', null), plan('b', '2030-01-08', null)], expenses };
  const s = summarize(state, '2030-01-05');
  assert.deepEqual([s.during, s.daysLeft, s.perDay, s.before, s.startDate, s.endDate], [true, 4, 112500, 500000, '2030-01-04', '2030-01-08']);
  for (const today of ['2030-01-03', '2030-01-04', '2030-01-08', '2030-01-09']) assert.equal(summarize(state, today).during, tripPhase(state.trip, state.plans, today).phase === 'during');
});
test('예산 막대: 쓴 돈과 예정을 나누고 넘치지 않는다', () => {
  const bar = (budget, spentWon, plannedWon) => { const s = summarize({ trip: { ...trip, budget }, plans: plannedWon ? [plan('p', '2030-01-07', plannedWon, { currency: 'KRW' })] : [], expenses: spentWon ? [spend('1', '2030-01-04', '식비', spentWon)] : [] }, '2030-01-05'); return [s.remaining, s.afterPlanned, s.bar]; };
  assert.deepEqual(bar(2000000, 0, 1988045), [2000000, 11955, { used: 0, planned: 0.9940225 }]);
  assert.deepEqual(bar(1000000, 250000, 500000), [750000, 250000, { used: 0.25, planned: 0.5 }]);
  assert.deepEqual(bar(1000000, 750000, 500000), [250000, -250000, { used: 0.75, planned: 0.25 }]);
  assert.deepEqual(bar(1000000, 1500000, 500000), [-500000, -1000000, { used: 1, planned: 0 }]);
  assert.equal(bar(0, 1000, 1000)[2], null);
});
test('요약: 여행 중', () => {
  const s = summarize({ trip, plans, expenses }, '2030-01-05');
  assert.deepEqual([s.spent, s.remaining, s.afterPlanned, s.before, s.local, s.todayWon, s.daysLeft], [550000, 450000, 327100, 500000, 50000, 39584, 4]);
  assert.equal(s.perDay, 81775);
  assert.equal(s.usedRatio, 0.55);
});
test('요약: 마지막 날·기간 밖·초과·예산 없음·기간 없음', () => {
  assert.deepEqual([summarize({ trip, plans, expenses }, '2030-01-08').daysLeft, summarize({ trip, plans, expenses }, '2030-01-08').perDay], [1, 327100]);
  for (const today of ['2030-01-03', '2030-01-09']) assert.deepEqual([summarize({ trip, plans, expenses }, today).during, summarize({ trip, plans, expenses }, today).perDay], [false, null]);
  const over = summarize({ trip: { ...trip, budget: 500000 }, plans, expenses }, '2030-01-05');
  assert.deepEqual([over.remaining, over.perDay], [-50000, 0]);
  const none = summarize({ trip: { ...trip, budget: 0, startDate: null, endDate: null }, plans: [], expenses }, '2030-01-05');
  assert.deepEqual([none.remaining, none.afterPlanned, none.usedRatio, none.before, none.local, none.perDay], [null, null, null, null, null, null]);
});
test('분류·결제 수단별 합계', () => {
  assert.deepEqual(byCategory(expenses).map(({ key, won }) => [key, won]), [['교통', 500000], ['식비', 40416], ['입장료', 9584]]);
  assert.deepEqual(byMethod(expenses).map(({ key, won }) => [key, won]), [['현금', 20000], ['카드', 500000], ['미지정', 30000]]);
  assert.deepEqual(byCategory([]), []);
  assert.deepEqual([0, 0.004, 0.29, 0.999, 1, 1.2].map(percentLabel), ['0%', '1% 미만', '29%', '99%', '100%', '120%']);
});
test('날짜별 합계는 안 쓴 날도 0원, 여행 전 결제는 뺀다', () => {
  assert.deepEqual(dailyTotals(expenses, trip, '2030-01-06'), [{ date: '2030-01-04', won: 10416 }, { date: '2030-01-05', won: 39584 }, { date: '2030-01-06', won: 0 }]);
  assert.deepEqual(dailyTotals(expenses, trip, '2030-02-01').length, 5);
  assert.deepEqual(dailyTotals(expenses, {}, '2030-01-06').map(({ date }) => date), ['2029-12-01', '2030-01-04', '2030-01-05']);
});
test('거르기와 묶기', () => {
  const ids = (filter) => filterExpenses(expenses, filter).map(({ id }) => id);
  assert.deepEqual([ids({}), ids({ category: '식비' }), ids({ method: '현금' }), ids({ method: '미지정' }), ids({ category: '식비', method: '현금' }), ids({ date: '2030-01-05' }), ids({ date: '2030-01-05', method: '현금' })], [['1', '2', '3', '4'], ['2', '3'], ['2', '4'], ['3'], ['2'], ['3', '4'], ['4']]);
  assert.deepEqual(groupByDate(expenses).map(({ date, won, items }) => [date, won, items.map(({ id }) => id)]), [['2030-01-05', 39584, ['4', '3']], ['2030-01-04', 10416, ['2']], ['2029-12-01', 500000, ['1']]]);
});
test('CSV: BOM, 따옴표, 수식 막기', () => {
  const rows = [spend('2', '2030-01-05', '식비', 311, { note: '=SUM("a")', currency: 'EGP', amount: 12.55, rate: 24.8, method: '현금', planId: 'b' }), spend('1', '2030-01-04', '기타', 1000, { note: '-할인', method: null, planId: '없음' })];
  assert.equal(toCsv(rows, [plan('b', '2030-01-05', 1, { title: '@예시, 신전' })]), [
    '\ufeff"날짜","분류","메모","통화","금액","환율","원화","결제 수단","연결 일정"',
    '"2030-01-04","기타","\'-할인","KRW","1000","","1000","",""',
    '"2030-01-05","식비","\'=SUM(""a"")","EGP","12.55","24.8","311","현금","\'@예시, 신전"',
  ].join('\r\n'));
});
test('환율 계산과 일정에서 넘어온 값', () => {
  assert.deepEqual([wonToCurrency(10000, 24.8), wonToCurrency(24.8, 24.8)], [403.23, 1]);
  assert.deepEqual(planDefaults(plan('b', '2030-01-07', 100), [], rates, '2030-01-05'), { planId: 'b', amount: 100, currency: 'EGP', category: '입장료', note: '예시 b' });
  assert.equal(planDefaults(plan('d', '2030-01-07', null), [], rates, '2030-01-05').amount, null);
});

test('예정: 낼 수단별로 통화마다 더하고, 지출로 적을 때 그 수단을 채운다', () => {
  const stays = [
    plan('h', '2030-01-06', 69, { currency: 'USD', method: '카드', category: '숙소' }),
    plan('g', '2030-01-07', 30.18, { currency: 'USD', method: '현금', category: '숙소' }),
    plan('t', '2030-01-07', 550, { method: '현금' }),
    plan('m', '2030-01-07', 0.1, { currency: 'USD', method: '현금' }),
    plan('x', '2030-01-08', 700),
  ];
  const { items, methods } = plannedCosts(stays, [], rates, '2030-01-05');
  assert.deepEqual(methods, [
    { method: '현금', won: 40381 + 13640 + 134, count: 3, sums: [{ currency: 'USD', amount: 30.28 }, { currency: 'EGP', amount: 550 }] },
    { method: '카드', won: 92322, count: 1, sums: [{ currency: 'USD', amount: 69 }] },
    { method: '미지정', won: 17360, count: 1, sums: [{ currency: 'EGP', amount: 700 }] },
  ]);
  assert.deepEqual(byPayMethod(items.filter(({ plan }) => plan.method === '카드')).map(({ method }) => method), ['카드']);
  assert.equal(planDefaults(stays[1], [], rates, '2030-01-05').method, '현금');
  assert.equal('method' in planDefaults(stays[4], [], rates, '2030-01-05'), false);
});

test('따로 적은 예정: 날짜 없이 합계에 들어가고, 이어진 지출만큼 줄고, 다 쓰면 빠진다', () => {
  const extra = (id, input) => normalizeExtra({ id, createdAt: 1, currency: 'EGP', ...input }).item;
  const tip = extra('tip', { category: '팁', amount: 1000, method: '현금' });
  const gift = extra('gift', { category: '기념품', title: '향신료', amount: 500 });
  assert.equal(tip.title, '팁');
  assert.ok(normalizeExtra({ id: 'x', category: '팁', amount: 0 }).errors.amount);
  const paid = (amount) => [spend('1', '2030-01-05', '팁', Math.round(amount * 24.8), { currency: 'EGP', amount, rate: 24.8, planId: 'tip' })];
  const run = (expenses, today = '2030-01-05') => summarize({ trip, plans: [plan('b', '2030-01-07', 100)], expenses, extras: [tip, gift] }, today).planned;
  assert.deepEqual([run([]).items.map((item) => item.plan.id), run([]).won, run([]).unknown], [['b', 'tip', 'gift'], 39680, 0]);
  assert.equal(run(paid(300), '2030-02-01').items.find((item) => item.plan.id === 'tip').amount, 700);
  assert.equal(run(paid(1000)).items.some((item) => item.plan.id === 'tip'), false);
  assert.deepEqual(planDefaults(tip, paid(300), rates, '2030-01-05'), { planId: 'tip', amount: 700, currency: 'EGP', category: '팁', note: '팁', method: '현금' });
});

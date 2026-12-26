// 가계부 계산. 순수 함수만 둡니다(오늘 날짜·환율은 인자로 받습니다).
import { EXPENSE_CATEGORIES, PAY_METHODS, addDays, daysBetween, toWon } from '../model.js';
import { tripPhase } from './home.js';

export const NO_METHOD = '미지정';
const PLAN_TO_EXPENSE = { 항공: '교통', 이동: '교통', 숙소: '숙소', 관광: '입장료', 투어: '입장료', 식사: '식비', 기타: '기타' };

export const sumWon = (expenses) => expenses.reduce((sum, item) => sum + item.won, 0);
export const methodOf = (expense) => expense.method || NO_METHOD;

// 입력한 글자 → 숫자. 비어 있으면 null, 읽을 수 없으면 NaN. '12,55' 처럼 쉼표가 소수점인 자판도 받습니다.
export function parseAmount(value) {
  const raw = String(value ?? '').replace(/\s/g, '');
  if (!raw) return null;
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(raw)) return Number(raw.replaceAll(',', ''));
  if (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(raw)) return Number(raw.replace(',', '.'));
  return NaN;
}

// 지출의 환율과 원화. 수정할 때 통화가 같으면 기록 당시 환율을, 금액까지 같으면 원화도 그대로 지킵니다. typedRate 는 직접 고친 환율(안 고쳤으면 null).
export function priceExpense({ amount, currency, typedRate = null, previous = null, rates }) {
  const kept = previous?.currency === currency;
  const rate = currency === 'KRW' ? null : typedRate ?? (kept ? previous.rate : rates[currency]);
  return { rate, won: kept && amount === previous.amount && rate === previous.rate ? previous.won : toWon(amount, currency, { [currency]: rate }) };
}

export const wonToCurrency = (won, rate) => Math.round((won / rate) * 100) / 100;

// 일정 하나에서 아직 나갈 돈. 없으면 null. paid 는 그 일정에 연결된 지출입니다.
// won 은 예정 합계에 넣는 원화, amount·currency 는 지출 시트에 채울 금액입니다. 일정과 같은 통화로만 냈으면 남은 외화를 지금 환율로 바꾸고, 섞였으면 원화로 뺍니다.
export function planBalance(plan, paid, rates, today) {
  if (!(plan.amount > 0)) return null;
  const estimateWon = toWon(plan.amount, plan.currency, rates);
  if (!paid.length) return { won: estimateWon, estimateWon, paidWon: 0, paidAmount: null, amount: plan.amount, currency: plan.currency };
  if ((plan.endDate || plan.date) < today) return null; // 지난 일정은 실제 가격이 더 쌌던 것으로 봅니다.
  const paidWon = sumWon(paid);
  // 남은 돈이 예상의 5% 이하면 환율·끝수 차이로 보고 다 낸 것으로 칩니다.
  if (paid.some(({ currency }) => currency !== plan.currency)) {
    const won = estimateWon - paidWon;
    return won * 20 <= estimateWon ? null : { won, estimateWon, paidWon, paidAmount: null, amount: won, currency: 'KRW' };
  }
  const cents = (value) => Math.round(value * 100);
  const paidCents = paid.reduce((sum, item) => sum + cents(item.amount), 0);
  const restCents = cents(plan.amount) - paidCents;
  if (restCents * 20 <= cents(plan.amount)) return null;
  const amount = restCents / 100;
  return { won: toWon(amount, plan.currency, rates), estimateWon, paidWon, paidAmount: paidCents / 100, amount, currency: plan.currency };
}
const paidFor = (plan, expenses) => expenses.filter(({ planId }) => planId === plan.id);

// 일정에서 지출 시트로 넘어갈 때 채울 값. 이미 다 냈으면 금액은 비워 둡니다.
export function planDefaults(plan, expenses, rates, today) {
  const balance = planBalance(plan, paidFor(plan, expenses), rates, today);
  return { planId: plan.id, amount: balance?.amount ?? null, currency: balance?.currency ?? plan.currency, category: PLAN_TO_EXPENSE[plan.category] ?? plan.category, note: plan.title, ...(plan.method && { method: plan.method }) };
}

// 앞으로 나갈 일정 비용과 잔금. 금액도 지출도 없는 일정은 더하지 않고 수만 셉니다.
// extras 는 일정 없이 따로 적은 예정입니다. 날짜가 없어 지난 것으로 보지 않고, 목록에서는 일정 뒤에 둡니다.
export function plannedCosts(plans, expenses, rates, today, extras = []) {
  const items = [...plans, ...[...extras].sort((a, b) => a.createdAt - b.createdAt)].map((plan) => ({ plan, ...planBalance(plan, paidFor(plan, expenses), rates, today) })).filter(({ won }) => won > 0)
    .sort((a, b) => (a.plan.date || '9999').localeCompare(b.plan.date || '9999') || (a.plan.time || '99').localeCompare(b.plan.time || '99'));
  return { items, won: sumWon(items), methods: byPayMethod(items), unknown: plans.filter((plan) => plan.amount === null && !paidFor(plan, expenses).length).length };
}

// 예정 비용을 낼 수단(현금·카드·미지정)별로 묶고 통화마다 더합니다. 현금은 통화별로 챙겨야 해서 원화로 합치지 않습니다.
export function byPayMethod(items) {
  return [...PAY_METHODS, NO_METHOD].map((method) => {
    const mine = items.filter(({ plan }) => (plan.method || NO_METHOD) === method);
    const cents = new Map();
    for (const { amount, currency } of mine) cents.set(currency, (cents.get(currency) || 0) + Math.round(amount * 100));
    return { method, won: sumWon(mine), count: mine.length, sums: [...cents].map(([currency, value]) => ({ currency, amount: value / 100 })) };
  }).filter(({ count }) => count > 0);
}

export function summarize({ trip, plans, expenses, extras }, today) {
  const { budget } = trip;
  const { phase, dates } = tripPhase(trip, plans, today); // 홈과 같은 기준: 정한 기간과 등록한 일정을 합친 범위
  const startDate = dates[0] ?? null, endDate = dates.at(-1) ?? null;
  const spent = sumWon(expenses);
  const planned = plannedCosts(plans, expenses, trip.rates, today, extras);
  const during = phase === 'during';
  const daysLeft = during ? daysBetween(today, endDate) + 1 : 0;
  const remaining = budget > 0 ? budget - spent : null;
  const afterPlanned = remaining === null ? null : remaining - planned.won;
  const before = startDate ? sumWon(expenses.filter(({ date }) => date < startDate)) : null;
  const used = budget > 0 ? Math.min(1, spent / budget) : 0;
  return {
    startDate, endDate, budget, spent, remaining, planned, afterPlanned, during, daysLeft, before,
    local: before === null ? null : spent - before,
    usedRatio: budget > 0 ? spent / budget : null,
    bar: budget > 0 ? { used, planned: Math.min(1 - used, planned.won / budget) } : null, // 예산 막대에서 쓴 돈과 예정이 차지하는 몫
    todayWon: sumWon(expenses.filter(({ date }) => date === today)),
    // 예정 비용을 먼저 떼어 두고 오늘을 포함한 남은 날로 나눕니다.
    perDay: during && afterPlanned !== null ? Math.max(0, Math.floor(afterPlanned / daysLeft)) : null,
  };
}

function shares(expenses, keys, keyOf) {
  const total = sumWon(expenses);
  return keys.map((key) => ({ key, won: sumWon(expenses.filter((item) => keyOf(item) === key)) }))
    .filter(({ won }) => won > 0)
    .map((row) => ({ ...row, ratio: row.won / total }));
}
export const byCategory = (expenses) => shares(expenses, EXPENSE_CATEGORIES, ({ category }) => category).sort((a, b) => b.won - a.won);
export const byMethod = (expenses) => shares(expenses, [...PAY_METHODS, NO_METHOD], methodOf);

// 100% 가 아닌데 100% 로, 0 이 아닌데 0% 로 보이지 않게 내림합니다.
export const percentLabel = (ratio) => (ratio > 0 && ratio < 0.01 ? '1% 미만' : `${Math.floor(ratio * 100 + 1e-9)}%`);

// 날짜별 합계(오래된 날부터). 여행 기간이 있으면 첫날부터 오늘까지 안 쓴 날도 0원으로 넣고, 여행 전 결제는 뺍니다.
export function dailyTotals(expenses, { startDate, endDate }, today) {
  const days = new Map();
  if (startDate && endDate) for (let date = startDate; date <= endDate && date <= today; date = addDays(date, 1)) days.set(date, 0);
  for (const { date, won } of expenses) if (!startDate || date >= startDate) days.set(date, (days.get(date) || 0) + won);
  return [...days].map(([date, won]) => ({ date, won })).sort((a, b) => a.date.localeCompare(b.date));
}

export const filterExpenses = (expenses, { date = '', category = '', method = '' }) => expenses.filter((item) => (!date || item.date === date) && (!category || item.category === category) && (!method || methodOf(item) === method));

// 최근 날짜부터, 같은 날은 나중에 적은 것부터
export function groupByDate(expenses) {
  const groups = new Map();
  for (const item of [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)) {
    if (!groups.has(item.date)) groups.set(item.date, []);
    groups.get(item.date).push(item);
  }
  return [...groups].map(([date, items]) => ({ date, items, won: sumWon(items) }));
}

// 엑셀이 수식으로 실행하지 않도록 =, +, -, @ 로 시작하는 글자 앞에 ' 를 붙입니다.
const safeText = (value) => (/^\s*[=+\-@＝＋－＠]/.test(value) ? `'${value}` : value);
export function toCsv(expenses, plans) {
  const titles = new Map(plans.map(({ id, title }) => [id, title]));
  const rows = [...expenses].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((item) => [item.date, item.category, safeText(item.note), item.currency, item.amount, item.rate ?? '', item.won, item.method || '', safeText(titles.get(item.planId) || '')]);
  const header = ['날짜', '분류', '메모', '통화', '금액', '환율', '원화', '결제 수단', '연결 일정'];
  return `\ufeff${[header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')}`;
}

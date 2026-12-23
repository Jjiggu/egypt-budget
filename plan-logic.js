// 순수 함수만 둡니다. DB·현재 시각·DOM 은 읽지 않고 필요한 값은 인자로 받습니다.
export const CATEGORIES = ['항공', '이동', '숙소', '관광', '투어', '식사', '기타'];
export const STATUSES = ['예약됨', '미예약', '확인 필요', '예약 불필요'];
export const LIMITS = { title: 80, place: 120, note: 500, link: 500, amount: 1e12, days: 90 };

const DAY = 86400000;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const lastDay = (item) => item.endDate || item.date;
const covers = (item, date) => item.date <= date && date <= lastDay(item);

export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY;
export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

export function isDate(value) {
  if (typeof value !== 'string' || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function isWebLink(value) {
  try {
    return /^https?:\/\//i.test(value) && Boolean(new URL(value));
  } catch {
    return false;
  }
}

// 저장 전 검증. errors 가 비어 있으면 item 을 그대로 저장해도 됩니다. supabase/plans.sql 의 check 와 같은 기준입니다.
export function normalizePlan(input) {
  const errors = {};
  const blank = input.amount === '' || input.amount === null || input.amount === undefined;
  const item = {
    id: input.id,
    date: input.date,
    endDate: input.endDate && input.endDate !== input.date ? input.endDate : null,
    time: input.time || null,
    category: input.category,
    title: text(input.title),
    place: text(input.place),
    status: input.status || '미예약',
    currency: input.currency || 'EGP',
    amount: blank ? null : Number(input.amount),
    note: text(input.note),
    link: text(input.link),
    createdAt: Number.isFinite(input.createdAt) ? input.createdAt : 0,
  };
  if (typeof item.id !== 'string' || !item.id) errors.id = '일정 번호가 없습니다.';
  if (!isDate(item.date)) errors.date = '날짜를 확인해 주세요.';
  if (item.endDate !== null) {
    if (!isDate(item.endDate)) errors.endDate = '마지막 날짜를 확인해 주세요.';
    else if (item.endDate < item.date) errors.endDate = '마지막 날짜는 시작 날짜보다 빠를 수 없어요.';
    else if (daysBetween(item.date, item.endDate) > LIMITS.days) errors.endDate = `한 일정은 ${LIMITS.days}일까지 등록할 수 있어요.`;
  }
  if (item.time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) errors.time = '시각을 확인해 주세요.';
  if (!CATEGORIES.includes(item.category)) errors.category = '종류를 선택해 주세요.';
  if (!item.title) errors.title = '제목을 입력해 주세요.';
  for (const key of ['title', 'place', 'note', 'link']) {
    if (item[key].length > LIMITS[key]) errors[key] = `${LIMITS[key]}자까지 입력할 수 있어요.`;
  }
  if (!STATUSES.includes(item.status)) errors.status = '예약 상태를 선택해 주세요.';
  if (!['EGP', 'KRW'].includes(item.currency)) errors.currency = '통화를 선택해 주세요.';
  if (item.amount !== null) {
    const digits = item.currency === 'KRW' ? 0 : 2;
    if (!(item.amount >= 0 && item.amount <= LIMITS.amount)) errors.amount = '예상 비용을 확인해 주세요.';
    else if (Number(item.amount.toFixed(digits)) !== item.amount) errors.amount = digits ? '소수점 둘째 자리까지 입력해 주세요.' : '원화는 소수점 없이 입력해 주세요.';
  }
  if (item.link && !isWebLink(item.link)) errors.link = 'https:// 또는 http:// 로 시작하는 주소만 넣을 수 있어요.';
  return { item, errors };
}

// 첫 일정부터 마지막 일정까지의 모든 날짜.
export function tripDates(items) {
  if (!items.length) return [];
  const first = items.map((item) => item.date).sort(compare)[0];
  const last = items.map(lastDay).sort(compare).at(-1);
  const all = (from, to) => Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));
  if (daysBetween(first, last) <= 366) return all(first, last);
  // 연도를 잘못 넣어도 탭이 수만 개 생기지 않게, 1년이 넘으면 일정이 있는 날만 보여 줍니다.
  return [...new Set(items.flatMap((item) => all(item.date, lastDay(item))))].sort(compare);
}

export const initialDate = (dates, today) => (dates.includes(today) ? today : dates[0] ?? null);

export function dayLabel(date, firstDate) {
  const [, month, day] = date.split('-').map(Number);
  return { day: `${daysBetween(firstDate, date) + 1}일차`, date: `${month}/${day}(${'일월화수목금토'[new Date(date).getUTCDay()]})` };
}

// 여러 날 일정에서 그날이 어디쯤인지. 하루짜리는 null 입니다.
export function stageOn(item, date) {
  if (!item.endDate) return null;
  return date === item.date ? 'start' : date === item.endDate ? 'end' : 'middle';
}

// 이어지는 일정 → 시각순 → 시각 없는 일정.
export function itemsOn(items, date) {
  const key = (item) => (item.date < date ? '' : item.time || '99:99');
  return items.filter((item) => covers(item, date))
    .sort((a, b) => compare(key(a), key(b)) || a.createdAt - b.createdAt || compare(a.id, b.id));
}

export const toWon = (item, rate) => (item.amount === null ? null : Math.round(item.currency === 'EGP' ? item.amount * rate : item.amount));

// 여러 날 일정도 시작일(date)에 한 번만 셉니다. date 를 빼면 전체 합계입니다.
export function estimateTotal(items, rate, date) {
  const target = date ? items.filter((item) => item.date === date) : items;
  const priced = target.filter((item) => item.amount !== null);
  return { won: priced.reduce((sum, item) => sum + toWon(item, rate), 0), priced: priced.length, undecided: target.length - priced.length };
}

export function spentOn(expenses, date) {
  const target = expenses.filter((expense) => expense.date === date);
  return { won: target.reduce((sum, expense) => sum + expense.won, 0), count: target.length };
}

// 여행 날짜 밖(출발 전 항공권 결제 등)에 쓴 돈.
export function spentOutside(expenses, dates) {
  const target = expenses.filter((expense) => !dates.includes(expense.date));
  return { won: target.reduce((sum, expense) => sum + expense.won, 0), count: target.length };
}

export function needsBooking(items) {
  return items.filter((item) => !['예약됨', '예약 불필요'].includes(item.status))
    .sort((a, b) => compare(a.date, b.date) || compare(a.time || '99:99', b.time || '99:99') || a.createdAt - b.createdAt);
}

// 숙소의 endDate 는 체크아웃 날이라 그날 밤은 빼고, endDate 가 없으면 1박으로 봅니다.
// 다음 날까지 이어지는 항공·이동·투어(기내, 야간열차, 캠프)는 거기서 자는 밤으로 봅니다.
export function nightsWithoutLodging(items) {
  const lodgings = items.filter((item) => item.category === '숙소' || (item.endDate && ['항공', '이동', '투어'].includes(item.category)));
  return tripDates(items).slice(0, -1)
    .filter((night) => !lodgings.some((item) => item.date <= night && night < (item.endDate || addDays(item.date, 1))));
}

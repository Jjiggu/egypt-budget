// 앱 전체가 쓰는 데이터 모양과 검증. 순수 함수만 둡니다(시각·DB·DOM 은 읽지 않음).
// supabase/v2.sql 의 check 제약과 같은 기준을 유지합니다.
import { FILE_LIMIT, FILE_TYPES } from './logic/files.js';

export const PLAN_CATEGORIES = ['항공', '이동', '숙소', '관광', '투어', '식사', '기타'];
export const PLAN_STATUSES = ['예약됨', '미예약', '확인 필요', '예약 불필요'];
export const EXPENSE_CATEGORIES = ['식비', '교통', '숙소', '입장료', '쇼핑', '기념품', '팁', '기타'];
export const CURRENCIES = ['EGP', 'KRW', 'USD'];
export const PAY_METHODS = ['현금', '카드'];
export const CHECK_GROUPS = ['필수', '예약', '전자기기', '약·건강', '세면·화장품', '옷·신발', '러닝', '생활용품', '현지', '기타'];
export const DEFAULT_TRIP = { title: '이집트 여행', startDate: null, endDate: null, budget: 0, rates: { EGP: 24.8, USD: 1338 } };
export const LIMITS = { title: 80, place: 120, city: 40, note: 500, link: 500, amount: 1e12, planDays: 90, checkTitle: 80 };

const DAY = 86400000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const blank = (value) => value === '' || value === null || value === undefined;
const stamp = (value) => (Number.isFinite(value) ? value : 0);

export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

export function isDate(value) {
  if (typeof value !== 'string' || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function isWebLink(value) {
  try { return /^https?:\/\//i.test(value) && Boolean(new URL(value)); } catch { return false; }
}

export const currencyDigits = (currency) => (currency === 'KRW' ? 0 : 2);

function checkAmount(amount, currency, errors) {
  const digits = currencyDigits(currency);
  if (!(amount >= 0 && amount <= LIMITS.amount)) errors.amount = '금액을 확인해 주세요.';
  else if (Number(amount.toFixed(digits)) !== amount) errors.amount = digits ? '소수점 둘째 자리까지 입력해 주세요.' : '원화는 소수점 없이 입력해 주세요.';
}

function checkLengths(item, keys, errors) {
  for (const key of keys) if (item[key].length > LIMITS[key]) errors[key] = `${LIMITS[key]}자까지 입력할 수 있어요.`;
}

// 모든 normalize 함수는 { item, errors } 를 돌려줍니다. errors 가 비어 있으면 item 을 그대로 저장합니다.
// 붙인 파일의 이름표. 내용은 따로 있습니다(js/files.js). 형식이 틀린 것은 뺍니다.
const FILE_ID = /^[\w-]{8,64}$/;
const normalizeFiles = (files) => (Array.isArray(files) ? files : [])
  .filter((file) => file && FILE_ID.test(file.id) && Object.hasOwn(FILE_TYPES, file.type) && Number.isSafeInteger(file.size) && file.size > 0)
  .slice(0, FILE_LIMIT.count).map(({ id, name, type, size }) => ({ id, name: text(name).slice(0, 120) || '이름 없는 파일', type, size }));

export function normalizePlan(input) {
  const errors = {};
  const hasPoint = !blank(input.lat) && !blank(input.lng);
  const item = {
    id: input.id,
    date: input.date,
    endDate: input.endDate && input.endDate !== input.date ? input.endDate : null,
    time: input.time || null,
    endTime: input.endTime || null,
    category: input.category,
    title: text(input.title),
    place: text(input.place),
    city: text(input.city),
    lat: hasPoint ? Number(input.lat) : null,
    lng: hasPoint ? Number(input.lng) : null,
    placeId: text(input.placeId) || null,
    status: input.status || '미예약',
    currency: input.currency || 'EGP',
    amount: blank(input.amount) ? null : Number(input.amount),
    method: PAY_METHODS.includes(input.method) ? input.method : null, // 낼 때 쓸 수단(현장 결제 준비용). 정하지 않았으면 null.
    note: text(input.note),
    link: text(input.link),
    // 항공·이동 전용. 비어 있으면 ''.
    from: text(input.from),
    to: text(input.to),
    vehicle: text(input.vehicle), // 편명, 열차 번호 등
    files: normalizeFiles(input.files),
    createdAt: stamp(input.createdAt),
  };
  if (typeof item.id !== 'string' || !item.id) errors.id = '일정 번호가 없습니다.';
  if (!isDate(item.date)) errors.date = '날짜를 확인해 주세요.';
  if (item.endDate !== null) {
    if (!isDate(item.endDate)) errors.endDate = '마지막 날짜를 확인해 주세요.';
    else if (item.endDate < item.date) errors.endDate = '마지막 날짜는 시작 날짜보다 빠를 수 없어요.';
    else if (daysBetween(item.date, item.endDate) > LIMITS.planDays) errors.endDate = `한 일정은 ${LIMITS.planDays}일까지 등록할 수 있어요.`;
  }
  if (item.time !== null && !TIME.test(item.time)) errors.time = '시각을 확인해 주세요.';
  if (item.endTime !== null && !TIME.test(item.endTime)) errors.endTime = '끝나는 시각을 확인해 주세요.';
  if (!PLAN_CATEGORIES.includes(item.category)) errors.category = '종류를 선택해 주세요.';
  if (!item.title) errors.title = '제목을 입력해 주세요.';
  checkLengths(item, ['title', 'place', 'city', 'note', 'link'], errors);
  for (const key of ['from', 'to', 'vehicle']) if (item[key].length > 80) errors[key] = '80자까지 입력할 수 있어요.';
  if (hasPoint && !(Math.abs(item.lat) <= 90 && Math.abs(item.lng) <= 180)) errors.place = '지도 위치를 확인해 주세요.';
  if (!PLAN_STATUSES.includes(item.status)) errors.status = '예약 상태를 선택해 주세요.';
  if (!CURRENCIES.includes(item.currency)) errors.currency = '통화를 선택해 주세요.';
  if (item.amount !== null) checkAmount(item.amount, item.currency, errors);
  if (item.link && !isWebLink(item.link)) errors.link = 'https:// 또는 http:// 로 시작하는 주소만 넣을 수 있어요.';
  return { item, errors };
}

// rate 는 기록 당시 환율(1 단위당 원), won 은 그때 환산한 금액입니다. 나중에 환율을 바꿔도 지난 지출은 변하지 않습니다.
export function normalizeExpense(input) {
  const errors = {};
  const currency = input.currency || 'EGP';
  const amount = Number(input.amount);
  const rate = currency === 'KRW' ? null : Number(input.rate);
  const item = {
    id: input.id,
    date: input.date,
    category: input.category,
    note: text(input.note),
    currency,
    amount,
    rate,
    won: Number.isSafeInteger(input.won) ? input.won : Math.round(currency === 'KRW' ? amount : amount * rate),
    method: PAY_METHODS.includes(input.method) ? input.method : null,
    planId: text(input.planId) || null,
    createdAt: stamp(input.createdAt),
  };
  if (typeof item.id !== 'string' || !item.id) errors.id = '지출 번호가 없습니다.';
  if (!isDate(item.date)) errors.date = '날짜를 확인해 주세요.';
  if (!EXPENSE_CATEGORIES.includes(item.category)) errors.category = '분류를 선택해 주세요.';
  if (item.note.length > 80) errors.note = '80자까지 입력할 수 있어요.';
  if (!CURRENCIES.includes(currency)) errors.currency = '통화를 선택해 주세요.';
  checkAmount(amount, currency, errors);
  if (!(amount > 0)) errors.amount = '0보다 큰 금액을 입력해 주세요.';
  if (currency !== 'KRW' && !(rate > 0 && rate <= 1e6)) errors.rate = '환율을 확인해 주세요.';
  if (!Object.keys(errors).length && !(Number.isSafeInteger(item.won) && item.won > 0)) errors.amount = '원화로 1원보다 작은 금액은 기록할 수 없어요.';
  return { item, errors };
}

// 일정 없이 따로 적은 예정 지출(기념품, 팁 등). 낸 돈은 지출의 planId 에 이 id 를 넣어 잇습니다.
export function normalizeExtra(input) {
  const errors = {};
  const item = {
    id: input.id,
    category: input.category,
    title: text(input.title) || text(input.category),
    currency: input.currency || 'EGP',
    amount: Number(input.amount),
    method: PAY_METHODS.includes(input.method) ? input.method : null,
    createdAt: stamp(input.createdAt),
  };
  if (typeof item.id !== 'string' || !item.id) errors.id = '예정 번호가 없습니다.';
  if (!EXPENSE_CATEGORIES.includes(item.category)) errors.category = '분류를 선택해 주세요.';
  checkLengths(item, ['title'], errors);
  if (!CURRENCIES.includes(item.currency)) errors.currency = '통화를 선택해 주세요.';
  checkAmount(item.amount, item.currency, errors);
  if (!(item.amount > 0)) errors.amount = '0보다 큰 금액을 입력해 주세요.';
  return { item, errors };
}

export function normalizeCheck(input) {
  const errors = {};
  // '짐' 은 묶음을 나누기 전 이름입니다. 저장된 행과 옛 백업에 남아 있습니다.
  const group = input.group === '짐' ? '생활용품' : input.group;
  const item = {
    id: input.id,
    group: CHECK_GROUPS.includes(group) ? group : '기타',
    title: text(input.title),
    done: input.done === true,
    createdAt: stamp(input.createdAt),
  };
  if (typeof item.id !== 'string' || !item.id) errors.id = '항목 번호가 없습니다.';
  if (!item.title) errors.title = '내용을 입력해 주세요.';
  if (item.title.length > LIMITS.checkTitle) errors.title = `${LIMITS.checkTitle}자까지 입력할 수 있어요.`;
  return { item, errors };
}

// 가고 싶은 곳으로 저장한 장소. placeId 는 js/data/places.js 의 id 입니다.
export function normalizeSaved(input) {
  const errors = {};
  const item = { id: input.id, placeId: text(input.placeId), createdAt: stamp(input.createdAt) };
  if (typeof item.id !== 'string' || !item.id) errors.id = '번호가 없습니다.';
  if (!item.placeId || item.placeId.length > 80) errors.placeId = '장소가 없습니다.';
  return { item, errors };
}

export function normalizeTrip(input) {
  const errors = {};
  const rates = input.rates || {};
  const item = {
    title: text(input.title) || DEFAULT_TRIP.title,
    startDate: input.startDate || null,
    endDate: input.endDate || null,
    budget: blank(input.budget) ? 0 : Number(input.budget),
    rates: { EGP: Number(rates.EGP ?? DEFAULT_TRIP.rates.EGP), USD: Number(rates.USD ?? DEFAULT_TRIP.rates.USD) },
  };
  if (item.title.length > 40) errors.title = '40자까지 입력할 수 있어요.';
  for (const key of ['startDate', 'endDate']) if (item[key] !== null && !isDate(item[key])) errors[key] = '날짜를 확인해 주세요.';
  if (!errors.startDate && !errors.endDate && item.startDate && item.endDate) {
    if (item.endDate < item.startDate) errors.endDate = '돌아오는 날은 떠나는 날보다 빠를 수 없어요.';
    else if (daysBetween(item.startDate, item.endDate) > LIMITS.planDays) errors.endDate = `여행은 ${LIMITS.planDays}일까지 설정할 수 있어요.`;
  }
  if (!(Number.isSafeInteger(item.budget) && item.budget >= 0 && item.budget <= LIMITS.amount)) errors.budget = '예산을 확인해 주세요.';
  for (const key of ['EGP', 'USD']) if (!(item.rates[key] > 0 && item.rates[key] <= 1e6)) errors.rates = '환율을 확인해 주세요.';
  return { item, errors };
}

export const NORMALIZERS = { plans: normalizePlan, expenses: normalizeExpense, extras: normalizeExtra, checks: normalizeCheck, saved: normalizeSaved };

// 금액 → 원. 금액이 없으면 null.
export function toWon(amount, currency, rates) {
  if (amount === null || amount === undefined) return null;
  return Math.round(currency === 'KRW' ? amount : amount * rates[currency]);
}

// 여행 날짜: 설정한 기간과 등록한 일정 기간을 합친 범위. 날짜 오타로 범위가 1년을 넘으면 설정한 기간만 씁니다.
export function tripDates(trip, plans) {
  const range = (from, to) => Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));
  const own = trip.startDate && trip.endDate ? [trip.startDate, trip.endDate] : [];
  const all = [...own, ...plans.flatMap((item) => [item.date, item.endDate || item.date])].sort();
  if (!all.length) return [];
  if (daysBetween(all[0], all.at(-1)) <= 366) return range(all[0], all.at(-1));
  return own.length ? range(own[0], own[1]) : [...new Set(all)];
}

export function dayLabel(date, firstDate) {
  const [, month, day] = date.split('-').map(Number);
  return { day: daysBetween(firstDate, date) + 1, short: `${month}.${day}`, weekday: '일월화수목금토'[new Date(date).getUTCDay()] };
}

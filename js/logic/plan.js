// 일정 화면의 판단·계산. 순수 함수만 둡니다.
import { LIMITS, addDays, dayLabel, daysBetween, isWebLink, toWon, tripDates } from '../model.js';
import { parseAmount } from './money.js';

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const lastDay = (item) => item.endDate || item.date;

export const isMove = (category) => category === '항공' || category === '이동';
export const hasPoint = (item) => item.lat !== null && item.lng !== null && item.lat !== undefined && item.lng !== undefined;
export const initialDate = (dates, today, wanted) => (dates.includes(wanted) ? wanted : dates.includes(today) ? today : null);

// 여러 날 일정에서 그날이 어디쯤인지. 하루짜리는 null.
export function stageOn(item, date) {
  if (!item.endDate) return null;
  return date === item.date ? 'start' : date === item.endDate ? 'end' : 'middle';
}

// 이어지는 일정 → 시각순 → 시각 없는 일정. 끝나는 날에는 끝나는 시각 자리에 놓습니다.
export function itemsOn(plans, date) {
  const key = (item) => (item.date === date ? item.time || '99:99' : (item.endDate === date && item.endTime) || '');
  return plans.filter((item) => item.date <= date && date <= lastDay(item))
    .sort((a, b) => compare(key(a), key(b)) || a.createdAt - b.createdAt || compare(a.id, b.id));
}

export const untimedOn = (plans, date) => itemsOn(plans, date).filter((item) => item.date === date && !item.time);

// 시각 없는 일정을 위(-1)·아래(+1)로 옮깁니다. createdAt 이 바뀐 항목만 돌려주니 그대로 저장하면 됩니다.
export function moveUntimed(plans, date, id, step) {
  const list = untimedOn(plans, date);
  const from = list.findIndex((item) => item.id === id), to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return [];
  const stamps = list.map((item) => item.createdAt);
  for (let index = 1; index < stamps.length; index += 1) stamps[index] = Math.max(stamps[index], stamps[index - 1] + 1);
  list.splice(to, 0, ...list.splice(from, 1));
  return list.map((item, index) => ({ ...item, createdAt: stamps[index] })).filter((item) => plans.find((old) => old.id === item.id).createdAt !== item.createdAt);
}

const plainText = (value) => String(value || '').toLowerCase().replace(/[\s·\-_'’]/g, '');
// 글 속의 아는 도시 이름(«아부 심벨 공항» → 아부심벨). 없으면 ''.
export const knownCity = (text, cityNames) => [...cityNames].find((city) => plainText(text).includes(plainText(city))) || '';

// 도시 → 그 도시 장소 좌표의 평균.
export function cityCenters(places) {
  const sums = new Map();
  for (const { city, lat, lng } of places.filter(hasPoint)) {
    const sum = sums.get(city) || { lat: 0, lng: 0, count: 0 };
    sums.set(city, { lat: sum.lat + lat, lng: sum.lng + lng, count: sum.count + 1 });
  }
  return new Map([...sums].map(([city, { lat, lng, count }]) => [city, { lat: lat / count, lng: lng / count }]));
}

// 좌표가 없는 일정이 있는 도시. 이동은 도착지를 먼저 봅니다. 아는 도시(이집트)가 아니면 ''.
export const roughCity = (item, centers) => knownCity((isMove(item.category) && (item.to || item.from)) || item.city, centers.keys());

// 그날의 지도 핀. 좌표가 없으면 도시 중심에 rough 핀을 두고 같은 도시끼리 묶습니다.
// { points, pinOf: 일정 id → 핀, fit: 지도를 맞출 핀 }. 지도와 목록이 같은 번호를 씁니다.
export function dayPins(items, centers) {
  const pins = new Map(), pinOf = new Map();
  for (const item of items) {
    const exact = hasPoint(item), city = exact ? '' : roughCity(item, centers);
    if (!exact && !city) continue;
    const id = exact ? item.id : `city:${city}`, spot = exact ? item : centers.get(city);
    if (!pins.has(id)) pins.set(id, { id, lat: spot.lat, lng: spot.lng, label: String(pins.size + 1), title: exact ? item.title : `${city} 대략 위치`, tone: item.category === '숙소' ? 'night' : 'nile', rough: !exact });
    pinOf.set(item.id, pins.get(id));
  }
  const points = [...pins.values()], exact = points.filter((pin) => !pin.rough && inEgypt(pin));
  const near = exact.length ? exact : points.filter(inEgypt);
  return { points, pinOf, fit: near.length ? near : points };
}
// 직접 넣은 해외 공항 핀 때문에 지도가 세계 지도로 줄지 않게 합니다.
const inEgypt = ({ lat, lng }) => lat >= 21.5 && lat <= 32 && lng >= 24.5 && lng <= 37;

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function formatDistance(km) {
  if (km < 0.995) return `${Math.max(10, Math.round(km * 100) * 10)}m`;
  return `${km < 9.95 ? km.toFixed(1) : Math.round(km).toLocaleString('ko-KR')}km`;
}
export const directionsUrl = (from, to) => `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;

// 여러 날 일정도 시작일에 한 번만 셉니다. date 를 빼면 전체입니다.
export function estimateOn(plans, rates, date) {
  const target = date ? plans.filter((item) => item.date === date) : plans;
  const priced = target.filter((item) => item.amount !== null);
  return { won: priced.reduce((sum, item) => sum + toWon(item.amount, item.currency, rates), 0), priced: priced.length, undecided: target.length - priced.length };
}
export function spentOn(expenses, date) {
  const target = date ? expenses.filter((item) => item.date === date) : expenses;
  return { won: target.reduce((sum, item) => sum + item.won, 0), count: target.length };
}

const byWhen = (a, b) => compare(a.date, b.date) || compare(a.time || '99:99', b.time || '99:99') || a.createdAt - b.createdAt;
export const needsBooking = (plans) => plans.filter((item) => item.status === '미예약' || item.status === '확인 필요').sort(byWhen);

// 그 일정으로 밤을 보내는 구간의 끝(그날 밤은 빼고). 밤을 보내지 않으면 null.
function sleepsUntil(item) {
  if (item.category === '숙소') return item.endDate || addDays(item.date, 1);
  if (item.endDate && (isMove(item.category) || item.category === '투어')) return item.endDate;
  return null;
}
const coversNight = (item, night) => item.date <= night && night < (sleepsUntil(item) ?? item.date);

export const nightsWithoutLodging = (trip, plans) => tripDates(trip, plans).slice(0, -1).filter((night) => !plans.some((item) => coversNight(item, night)));

// 이어진 밤을 한 묶음으로: [{ from, until(체크아웃 날), nights }]
export function groupNights(nights) {
  const groups = [];
  for (const night of nights) {
    const last = groups.at(-1);
    if (last?.until === night) { last.until = addDays(night, 1); last.nights += 1; } else groups.push({ from: night, until: addDays(night, 1), nights: 1 });
  }
  return groups;
}

// 그날 차지하는 시간(분). 숙소와 여러 날짜리 투어·관광은 다른 일정을 품는 것이라 겹침에서 뺍니다.
function spanOn(item, date) {
  if (item.category === '숙소' || (item.endDate && !isMove(item.category))) return null;
  if (item.date !== date) return item.endDate !== date ? [0, 1440] : item.endTime ? [0, minutes(item.endTime)] : null;
  if (!item.time) return null;
  const start = minutes(item.time);
  if (item.endDate) return [start, 1440];
  // 시차로 도착 시각이 더 이른 이동은 얼마나 걸리는지 알 수 없어 출발 시각만 봅니다.
  return [start, item.endTime ? Math.max(start, minutes(item.endTime)) : start];
}
export function overlapsOn(plans, date) {
  const list = itemsOn(plans, date).map((item) => ({ item, span: spanOn(item, date) })).filter(({ span }) => span);
  return list.flatMap((a, index) => list.slice(index + 1)
    .filter((b) => a.span[0] === b.span[0] || (a.span[0] < b.span[1] && b.span[0] < a.span[1]))
    .map((b) => ({ date, a: a.item, b: b.item })));
}

export function findIssues(trip, plans) {
  if (!plans.length) return { booking: [], nights: [], overlaps: [], count: 0 };
  const booking = needsBooking(plans), nights = groupNights(nightsWithoutLodging(trip, plans));
  // 밤새 가는 두 이동이 이틀 겹쳐도 한 번만 알립니다.
  const seen = new Set();
  const overlaps = tripDates(trip, plans).flatMap((date) => overlapsOn(plans, date)).filter(({ a, b }) => {
    const key = [a.id, b.id].sort().join('|');
    return !seen.has(key) && seen.add(key);
  });
  return { booking, nights, overlaps, count: booking.length + nights.length + overlaps.length };
}

export const citiesOn = (plans, date) => [...new Set(itemsOn(plans, date).map((item) => item.city).filter(Boolean))];

// 머무는 도시 순서: [{ city, dates, point, rough }]. rough 는 좌표가 없어 도시 중심을 쓴 경우입니다. 그날 밤을 보내는 곳 → 그날 마지막 일정 → 전날 도시 순으로 봅니다.
export function cityStops(dates, plans, centers = new Map()) {
  const stops = [];
  for (const date of dates) {
    const items = itemsOn(plans, date);
    const night = items.filter((item) => item.city && coversNight(item, date)).sort((a, b) => (b.category === '숙소') - (a.category === '숙소') || compare(b.date, a.date))[0];
    const city = (night || items.filter((item) => item.city).at(-1))?.city || stops.at(-1)?.city || '';
    if (stops.length && stops.at(-1).city === city) stops.at(-1).dates.push(date);
    else stops.push({ city, dates: [date], point: null });
  }
  for (const stop of stops) {
    const spots = plans.filter((item) => stop.city && item.city === stop.city && hasPoint(item));
    if (spots.length) stop.point = { lat: spots.reduce((sum, item) => sum + item.lat, 0) / spots.length, lng: spots.reduce((sum, item) => sum + item.lng, 0) / spots.length };
    else stop.point = centers.get(knownCity(stop.city, centers.keys())) || null;
    stop.rough = !spots.length && Boolean(stop.point);
  }
  return stops;
}

export const dayRange = (dates, first) => {
  const from = dayLabel(dates[0], first).day, to = dayLabel(dates.at(-1), first).day;
  return from === to ? `${from}일차` : `${from}–${to}일차`;
};

// ── 등록 시트 ──

const NUMBER = '(-?\\d{1,3}(?:\\.\\d+)?)';
const makePoint = (match) => {
  if (!match) return null;
  const lat = Number(match[1]), lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};
// «30.04, 31.23» 이나 좌표가 든 지도 링크 → { lat, lng }. 없으면 null.
export function parsePoint(input) {
  const value = String(input ?? '').trim();
  const plain = makePoint(value.match(new RegExp(`^(?:geo:)?\\(?\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*\\)?(?:\\?.*)?$`)));
  if (plain) return plain;
  if (!isWebLink(value)) return null;
  let link = value;
  try { link = decodeURIComponent(value); } catch { /* 깨진 % 표기는 그대로 봅니다 */ }
  // 장소 자체의 좌표(!3d!4d)가 화면 가운데(@)보다 정확합니다.
  return makePoint([...link.matchAll(new RegExp(`!3d${NUMBER}!4d${NUMBER}`, 'g'))].at(-1))
    || makePoint(link.match(new RegExp(`[?&](?:q|query|ll|destination|daddr)=(?:loc:)?${NUMBER},[+\\s]*${NUMBER}(?![\\d.])`)))
    || makePoint(link.match(new RegExp(`[?&]mlat=${NUMBER}&mlon=${NUMBER}`)))
    || makePoint(link.match(new RegExp(`/(?:search|place)/${NUMBER},[+\\s]*${NUMBER}(?![\\d.])`)))
    || makePoint(link.match(new RegExp(`@${NUMBER},${NUMBER}`)));
}

export function searchPlaces(places, query, limit = 5) {
  const wanted = plainText(query);
  if (!wanted) return [];
  const rank = (place) => {
    const names = [plainText(place.name), plainText(place.nameEn)];
    if (names.some((name) => name.startsWith(wanted))) return 0;
    if (names.some((name) => name.includes(wanted))) return 1;
    return plainText(place.city).startsWith(wanted) ? 2 : 9;
  };
  return places.map((place) => ({ place, rank: rank(place) })).filter((item) => item.rank < 9).sort((a, b) => a.rank - b.rank).slice(0, limit).map(({ place }) => place);
}

// 핀에서 30km 안의 가장 가까운 아는 장소의 도시. 없으면 ''.
export function nearestCity(point, places) {
  const near = places.filter(hasPoint).map((place) => ({ city: place.city, km: distanceKm(point, place) })).sort((a, b) => a.km - b.km)[0];
  return near && near.km <= 30 ? near.city : '';
}

// 앱 목록에 없는 곳은 Photon(OSM 자료)에서 찾습니다. 한글 이름은 들어 있지 않아 한글 검색어는 보내지 않습니다.
export const hasHangul = (text) => /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(text);
export function onlineQuery(text) {
  const value = String(text ?? '').trim();
  if (value.length < 3 || hasHangul(value)) return null;
  return `https://photon.komoot.io/api/?bbox=24.6,21.7,37.1,31.8&limit=5&lang=en&q=${encodeURIComponent(value)}`; // bbox: 이집트
}
const OSM_KINDS = { archaeological_site: '유적', ruins: '유적', monument: '유적', museum: '박물관', attraction: '관광지', viewpoint: '전망', place_of_worship: '종교 건축', hotel: '숙소', hostel: '숙소', guest_house: '숙소', restaurant: '식당', cafe: '카페', aerodrome: '공항', station: '역', city: '도시', town: '도시', village: '마을', neighbourhood: '동네' };
// Photon 응답 → 장소 찾기 결과. 도시는 아는 장소에서 30km 안이면 그 도시, 아니면 Photon 의 도시 이름입니다.
export function fromPhoton(json, places) {
  return (json?.features || []).filter(({ properties, geometry }) => properties?.name && geometry?.coordinates?.length === 2).map(({ properties: p, geometry }) => {
    const [lng, lat] = geometry.coordinates, name = p.name.slice(0, LIMITS.title);
    return { name, nameEn: name, city: (nearestCity({ lat, lng }, places) || p.city || '').slice(0, LIMITS.city), kind: OSM_KINDS[p.osm_value] || String(p.osm_value || '').replaceAll('_', ' '), lat, lng };
  });
}

export const defaultStatus = (category) => (category === '식사' || category === '기타' ? '예약 불필요' : '미예약');

// 도착 날짜. 직접 고른 날(auto 아님)은 지키고, 아니면 시각이 바뀔 때마다 다시 정합니다: 도착이 더 이르면 다음 날, 아니면 빈 값.
export function arrivalDate({ date, endDate, time, endTime, auto }) {
  if (endDate && !auto) return endDate;
  return time && endTime && endTime < time ? addDays(date, 1) : '';
}
// 저장된 이동을 다시 열 때의 도착 날짜. 날짜 없이 더 이르게 도착하면 시차가 있는 같은 날입니다.
export function openedArrival({ date, endDate, time, endTime }) {
  const guess = arrivalDate({ date, time, endTime, auto: true });
  if (!endDate && guess) return { endDate: date, auto: false };
  return { endDate: endDate || '', auto: (endDate || '') === guess };
}

const routeTitle = (from, to) => [from, to].filter(Boolean).join(' → ').slice(0, LIMITS.title).trim();
// 구간으로 만든 제목이면 빈 칸으로 열어, 저장할 때 새 구간으로 다시 만들게 합니다.
export const titleToEdit = (item) => (isMove(item.category) && item.title === routeTitle(item.from, item.to) ? '' : item.title || '');

// 장소를 고를 때의 예상 비용. 비었거나 앞 장소에서 자동으로 넣은 값(auto)일 때만 바꿉니다.
export function priceForPlace({ amount, currency }, auto, place) {
  const untouched = !amount.trim() || (auto && amount === auto.amount && currency === auto.currency);
  if (!untouched) return { amount, currency, auto: null };
  if (!place.price) return { amount: '', currency, auto: null };
  const next = { amount: String(place.price.amount), currency: place.price.currency };
  return { ...next, auto: next };
}
export const titleKeepsPlace = (title, place) => plainText(title).includes(plainText(place.name));

// 화면 값 → 저장할 값. 종류에 맞지 않는 칸은 비우고, 이동은 제목과 도시를 채웁니다. { input, errors }
export function planFromForm(values, cityNames = []) {
  const errors = {}, amount = parseAmount(values.amount);
  const input = { ...values, amount };
  if (Number.isNaN(amount)) errors.amount = '금액은 숫자만 입력해 주세요.';
  if (isMove(values.category)) {
    const from = values.from.trim(), to = values.to.trim();
    if (!from && !to && !values.title.trim()) errors.to = '도착지를 적어 주세요.';
    input.title = values.title.trim() || routeTitle(from, to);
    if (to) input.city = (knownCity(to, cityNames) || to).slice(0, LIMITS.city);
  } else {
    Object.assign(input, { from: '', to: '', vehicle: '' });
    if (values.category === '숙소' && !(values.endDate > values.date)) errors.endDate = '체크아웃은 체크인 다음 날부터 고를 수 있어요.';
    const sameDay = !values.endDate || values.endDate === values.date;
    if (sameDay && values.category !== '숙소' && values.time && values.endTime && values.endTime < values.time) errors.endTime = '다음 날 끝나면 마지막 날짜도 골라 주세요.';
  }
  return { input, errors };
}

// 화면을 다시 그려야 하는지. 동기화 상태만 바뀌면 그대로 둡니다.
export const needsRedraw = (before, after) => ['trip', 'plans', 'expenses', 'files', 'today'].some((key) => before[key] !== after[key]);

export const nightsOf = (item) => (item.endDate ? daysBetween(item.date, item.endDate) : 1);

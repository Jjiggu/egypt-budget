// 홈 화면의 판단. 순수 함수만 둡니다. now 는 'HH:MM'.
import { CHECK_GROUPS, addDays, daysBetween, tripDates } from '../model.js';
import { cityStops, groupNights, isMove, needsBooking, nightsWithoutLodging } from './plan.js';

// 여행이 어느 때인지: none(날짜 없음) · before · during · after
export function tripPhase(trip, plans, today) {
  const dates = tripDates(trip, plans);
  if (!dates.length && trip.startDate) dates.push(trip.startDate);
  if (!dates.length) return { phase: 'none', dates };
  const first = dates[0], last = dates.at(-1);
  if (today < first) return { phase: 'before', dates, daysLeft: daysBetween(today, first) };
  if (today > last) return { phase: 'after', dates };
  return { phase: 'during', dates, day: daysBetween(first, today) + 1, total: daysBetween(first, last) + 1 };
}

export const cityNames = (dates, plans) => [...new Set(cityStops(dates, plans).map(({ city }) => city).filter(Boolean))];

const startOf = (item) => `${item.date}T${item.time}`;
// 끝나는 시각이 없으면 두 시간짜리로 봅니다. 끝이 시작보다 이르면 다음 날 끝나는 것입니다.
// 단, 도착 날짜 없는 이동은 시차로 같은 날 도착한 것이라 걸린 시간을 알 수 없어 역시 두 시간으로 봅니다.
function endOf(item) {
  const sameDayByZone = isMove(item.category) && !item.endDate && item.endTime < item.time;
  if (item.endTime && !sameDayByZone) return `${item.endDate || (item.endTime < item.time ? addDays(item.date, 1) : item.date)}T${item.endTime}`;
  if (item.endDate) return `${item.endDate}T${isMove(item.category) ? '00:00' : '24:00'}`; // 이동은 도착 시각을 모르면 도착하는 날 0시까지로 봅니다
  const minutes = Number(item.time.slice(0, 2)) * 60 + Number(item.time.slice(3)) + 120;
  const hour = String(Math.floor(minutes / 60) % 24).padStart(2, '0');
  return `${addDays(item.date, Math.floor(minutes / 1440))}T${hour}:${String(minutes % 60).padStart(2, '0')}`;
}

// 지금 하는 일정과 바로 다음 일정. 숙소는 머무는 내내 «지금» 이 되지 않게 체크인만 다음 일정으로 봅니다.
export function nowAndNext(plans, today, now) {
  const at = `${today}T${now}`;
  const timed = plans.filter((item) => item.time).sort((a, b) => (startOf(a) < startOf(b) ? -1 : 1));
  const current = timed.filter((item) => item.category !== '숙소' && startOf(item) <= at && at < endOf(item)).at(-1) || null;
  const next = timed.find((item) => startOf(item) > at && item.date <= addDays(today, 1)) || null;
  return { current, next };
}

const sleepsAt = (item, night) => item.category === '숙소' && item.date <= night && night < (item.endDate || addDays(item.date, 1));
export const stayTonight = (plans, today) => plans.find((item) => sleepsAt(item, today)) || null;

// 숙소 일정은 있지만 아직 예약 전(미예약·확인 필요)인 밤: [{ night, stays }]
function unbookedNights(trip, plans) {
  const open = new Set(needsBooking(plans));
  return tripDates(trip, plans).slice(0, -1).map((night) => ({ night, stays: plans.filter((item) => sleepsAt(item, night)) }))
    .filter(({ stays }) => stays.length > 0 && stays.every((item) => open.has(item)));
}

export function readiness(trip, plans, checks) {
  return { booking: needsBooking(plans).length, nights: nightsWithoutLodging(trip, plans).length, unbooked: unbookedNights(trip, plans).length, checks: checks.filter(({ done }) => !done).length, noChecks: !checks.length };
}

// «떠나기 전에 할 일» 줄을 누르면 보여 줄 아직 안 끝난 것들. readiness 와 같은 기준입니다.
// booking: 예약 전·확인 필요 일정(날짜·시각 순) · nights: 숙소 없는 밤(이어진 밤은 한 묶음)
// stays: 예약 전 숙소와 그 숙소로만 보내는 밤 수 · checks: 안 챙긴 준비물을 묶음 순서대로(묶음 안은 넣은 순서)
export function readinessLists(trip, plans, checks) {
  const counts = new Map();
  for (const { stays } of unbookedNights(trip, plans)) for (const item of stays) counts.set(item, (counts.get(item) || 0) + 1);
  const booking = needsBooking(plans);
  const left = checks.filter(({ done }) => !done).sort((a, b) => a.createdAt - b.createdAt);
  return {
    booking,
    nights: groupNights(nightsWithoutLodging(trip, plans)),
    stays: booking.filter((item) => counts.has(item)).map((item) => ({ item, nights: counts.get(item) })),
    checks: CHECK_GROUPS.map((group) => ({ group, items: left.filter((item) => item.group === group) })).filter(({ items }) => items.length),
  };
}

// 앞으로 있을 항공·숙소. 오늘 도착하거나 체크아웃하는 것까지 보여 줍니다.
export const upcomingBookings = (plans, today, limit = 6) => plans.filter((item) => ['항공', '숙소'].includes(item.category) && (item.endDate || item.date) >= today)
  .sort((a, b) => (a.date + (a.time || '99') < b.date + (b.time || '99') ? -1 : 1)).slice(0, limit);

// ── 날씨 ── 도시 중심을 소수 첫째 자리로 반올림한 값만 보냅니다. 숙소나 일정의 좌표는 보내지 않습니다.
const CENTERS = { 카이로: [30, 31.2], 기자: [30, 31.1], 바하리야: [28.3, 28.9], 룩소르: [25.7, 32.6], 아스완: [24.1, 32.9], 아부심벨: [22.3, 31.6] };
const FORECAST_DAYS = 16;

// 날씨를 볼 날과 도시: 여행 중이면 오늘·내일, 전이면 첫 이틀. 예보 범위 밖이거나 모르는 도시면 뺍니다.
export function weatherDays(phase, plans, today) {
  if (phase.phase !== 'before' && phase.phase !== 'during') return [];
  const from = phase.phase === 'before' ? phase.dates[0] : today;
  const cities = new Map(cityStops(phase.dates, plans).flatMap(({ city, dates }) => dates.map((date) => [date, city])));
  return [from, addDays(from, 1)].filter((date) => daysBetween(today, date) < FORECAST_DAYS && CENTERS[cities.get(date)]).map((date) => ({ date, city: cities.get(date) }));
}

export function weatherUrl(city) {
  const [latitude, longitude] = CENTERS[city];
  return `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude, longitude, daily: 'weather_code,temperature_2m_max,temperature_2m_min', timezone: 'Africa/Cairo', forecast_days: FORECAST_DAYS })}`;
}

export function skyLabel(code) {
  if (code <= 1) return '맑음';
  if (code <= 3) return '구름';
  if (code <= 48) return '안개';
  if (code <= 67 || (code >= 80 && code <= 82)) return '비';
  if (code <= 86) return '눈';
  return '뇌우';
}

// 예보 응답에서 하루를 꺼냅니다. 모양이 다르거나 그날이 없으면 null.
export function readForecast(data, date) {
  const daily = data?.daily;
  const index = Array.isArray(daily?.time) ? daily.time.indexOf(date) : -1;
  const [code, high, low] = ['weather_code', 'temperature_2m_max', 'temperature_2m_min'].map((key) => daily?.[key]?.[index]);
  if (index < 0 || ![code, high, low].every(Number.isFinite)) return null;
  return { label: skyLabel(code), high: Math.round(high), low: Math.round(low) };
}

// ── 설정 ── 폼을 채운 때(base)와 달라진 칸만 추립니다. 폼을 여는 동안 다른 기기에서 받은 값을 옛 값으로 덮지 않게 합니다.
export function tripPatch(base, values) {
  const changed = Object.entries(values).filter(([key, value]) => value !== base[key]);
  const isRate = ([key]) => key === 'EGP' || key === 'USD';
  const rates = Object.fromEntries(changed.filter(isRate).map(([key, value]) => [key, Number(value)]));
  return { ...Object.fromEntries(changed.filter((entry) => !isRate(entry))), ...(Object.keys(rates).length && { rates }) };
}

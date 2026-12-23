// 장소 화면의 거르기·표시 계산. 순수 함수만 둡니다.
import { dayLabel, tripDates } from '../model.js';

const plain = (value) => String(value ?? '').normalize('NFKD').toLowerCase().replace(/[\s·\-_'’.,()\u0300-\u036f]/g, '');

// 띄어 쓴 낱말이 모두 들어 있는 장소만 남깁니다(이름·영어 이름·도시·종류·소개).
export function filterPlaces(places, { city = '', kind = '', query = '', only = null } = {}) {
  const words = query.trim().split(/\s+/).map(plain).filter(Boolean);
  return places.filter((place) => {
    if ((city && place.city !== city) || (kind && place.kind !== kind) || (only && !only.has(place.id))) return false;
    const text = [place.name, place.nameEn, place.city, place.kind, place.summary].map(plain).join('|');
    return words.every((word) => text.includes(word));
  });
}

// 장소 id → 일정에 들어 있는 날들([1, 2] = 1·2일차).
export function plannedDays(trip, plans) {
  const dates = tripDates(trip, plans), found = new Map();
  for (const plan of plans) {
    if (!plan.placeId) continue;
    const days = dates.filter((date) => plan.date <= date && date <= (plan.endDate || plan.date)).map((date) => dayLabel(date, dates[0]).day);
    found.set(plan.placeId, [...new Set([...(found.get(plan.placeId) || []), ...days])].sort((a, b) => a - b));
  }
  return found;
}

export const plannedText = (days) => (days?.length ? `${days.join('·')}일차에 있음` : '');

export function durationText(minutes) {
  if (!minutes) return '현장 확인';
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return `약 ${[hours && `${hours}시간`, rest && `${rest}분`].filter(Boolean).join(' ')}`;
}

export const shortDate = (date) => (date ? date.split('-').map(Number).join('. ') + '.' : '');

export function planDefaults(place, date) {
  const category = { 식당: '식사', 자연: '투어' }[place.kind] || '관광';
  return {
    title: place.name, place: place.nameEn, city: place.city, lat: place.lat, lng: place.lng, placeId: place.id, category,
    amount: place.price?.amount ?? null, currency: place.price?.currency ?? 'EGP', ...(date && { date }),
  };
}

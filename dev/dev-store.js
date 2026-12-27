// 개발 확인용 메모리 저장소. js/store.js 와 같은 모양입니다. 배포하지 않습니다. 예시는 모두 지어낸 값입니다.
import { DEFAULT_TRIP, NORMALIZERS, normalizeTrip } from '../js/model.js';

const plan = (id, input) => NORMALIZERS.plans({ id, createdAt: Number(id.slice(1)), ...input }).item;
const sample = () => ({
  user: { id: 'demo', email: 'demo@example.com' },
  sync: { state: 'saved', pending: 0, message: '모두 저장됨' },
  trip: { ...DEFAULT_TRIP, title: '예시 이집트 여행', startDate: '2030-01-04', endDate: '2030-01-08', budget: 2000000 },
  plans: [
    plan('p1', { date: '2030-01-04', time: '08:00', endTime: '12:30', category: '항공', title: '예시항공 카이로행', from: '아부다비', to: '카이로', vehicle: 'EX713', city: '카이로', status: '예약됨', currency: 'KRW', amount: 900000 }),
    plan('p2', { date: '2030-01-04', endDate: '2030-01-06', time: '15:00', category: '숙소', title: '예시 호텔', place: '예시 거리 1', city: '카이로', lat: 30.0444, lng: 31.2357, status: '예약됨', currency: 'KRW', amount: 90000, method: '카드' }),
    plan('p3', { date: '2030-01-05', time: '09:00', category: '관광', title: '기자 피라미드', place: 'Giza Necropolis', city: '기자', lat: 29.9792, lng: 31.1342, status: '미예약', currency: 'EGP', amount: 700 }),
    plan('p4', { date: '2030-01-05', time: '13:00', category: '식사', title: '피라미드 앞 점심', place: '예시 식당', city: '기자', lat: 29.9753, lng: 31.1376, status: '예약 불필요', currency: 'EGP', amount: 350 }),
    plan('p5', { date: '2030-01-05', time: '16:30', category: '관광', title: '이집트 박물관', place: 'Egyptian Museum', city: '카이로', lat: 30.0478, lng: 31.2336, status: '확인 필요', note: '마지막 입장 시각 확인' }),
    plan('p6', { date: '2030-01-06', endDate: '2030-01-07', time: '21:00', category: '이동', title: '예시 야간열차', from: '카이로', to: '룩소르', city: '룩소르', status: '미예약', currency: 'USD', amount: 90 }),
    plan('p7', { date: '2030-01-07', time: '10:00', category: '투어', title: '카르나크 신전 투어', place: 'Karnak', city: '룩소르', lat: 25.7188, lng: 32.6573, status: '예약됨', currency: 'USD', amount: 40, method: '현금', link: 'https://example.com/tour' }),
  ],
  expenses: [
    { id: 'e1', date: '2029-12-01', category: '교통', note: '예시항공 왕복', currency: 'KRW', amount: 900000, won: 900000, method: '카드', planId: 'p1', createdAt: 1 },
    { id: 'e2', date: '2030-01-04', category: '식비', note: '저녁', currency: 'EGP', amount: 420, rate: 24.8, method: '현금', createdAt: 2 },
    { id: 'e3', date: '2030-01-04', category: '교통', note: '공항 택시', currency: 'EGP', amount: 380, rate: 24.8, method: '카드', createdAt: 3 },
    { id: 'e4', date: '2030-01-05', category: '입장료', note: '피라미드', currency: 'EGP', amount: 700, rate: 24.8, method: '카드', planId: 'p3', createdAt: 4 },
    { id: 'e5', date: '2030-01-05', category: '기타', note: '비자', currency: 'USD', amount: 33, rate: 1338, method: '현금', createdAt: 5 },
  ].map((item) => NORMALIZERS.expenses(item).item),
  extras: [
    { id: 'x1', category: '기념품', title: '향신료와 파피루스', currency: 'EGP', amount: 1500, method: '현금', createdAt: 1 },
    { id: 'x2', category: '팁', currency: 'EGP', amount: 600, method: '현금', createdAt: 2 },
  ].map((item) => NORMALIZERS.extras(item).item),
  saved: [],
  checks: [{ id: 'c1', group: '필수', title: '여권 유효기간 확인', done: true, createdAt: 1 }, { id: 'c2', group: '전자기기', title: '보조 배터리', done: false, createdAt: 2 }],
});

export function createDevStore({ empty = false } = {}) {
  let state = sample();
  if (empty) state = { ...state, trip: { ...DEFAULT_TRIP }, plans: [], expenses: [], extras: [], saved: [], checks: [] };
  const listeners = new Set();
  const emit = (next) => { state = { ...state, ...next }; listeners.forEach((fn) => fn(state)); };
  return {
    get: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    put(collection, input) {
      const { item, errors } = NORMALIZERS[collection](input);
      if (Object.keys(errors).length) return { ok: false, errors };
      emit({ [collection]: [...state[collection].filter(({ id }) => id !== item.id), item] });
      return { ok: true, item };
    },
    remove(collection, id) { emit({ [collection]: state[collection].filter((item) => item.id !== id) }); return { ok: true }; },
    setTrip(patch) {
      const { item, errors } = normalizeTrip({ ...state.trip, ...patch });
      if (Object.keys(errors).length) return { ok: false, errors };
      emit({ trip: item });
      return { ok: true, item };
    },
  };
}

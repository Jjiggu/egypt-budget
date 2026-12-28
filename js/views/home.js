import { addDays, dayLabel, daysBetween } from '../model.js';
import { PLAN_ICON, STATUS_TONE, badge, button, el, emptyState, externalLink, formatWon, icon, mapsUrl, openSheet, toast } from '../ui.js';
import { cityNames, nowAndNext, readForecast, readiness, readinessLists, stayTonight, tripPhase, upcomingBookings, weatherDays, weatherUrl } from '../logic/home.js';
import { itemsOn } from '../logic/plan.js';
import { byCategory, summarize } from '../logic/money.js';
import { row } from './more.js';
import { budgetBar, plannedLine } from './money.js';
import { fileChips } from './file-viewer.js';

const SCENE = new URL('../../icons/nile.svg', import.meta.url).href;
const WEATHER = 'egypt-trip-v2:weather';
const FRESH = 3 * 3600000;
const clock = () => new Date().toTimeString().slice(0, 5);
const short = (date) => { const { short: text, weekday } = dayLabel(date, date); return `${text} ${weekday}`; };
const place = (item) => (item.from || item.to ? [item.from, item.to].filter(Boolean).join(' → ') : item.place);
const section = (title, action, ...children) => el('section', { className: 'section' }, el('div', { className: 'section-head' }, el('h2', { textContent: title }), action), ...children);
const textButton = (label, onclick) => el('button', { type: 'button', className: 'text-btn', textContent: label, dataset: { key: label }, onclick });

const openForm = (name, open, ctx, options) => import(`./${name}.js`).then((module) => module[open](ctx, options)).catch((error) => { console.error(error); toast('입력 화면을 열지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); });

const readCache = () => { try { return JSON.parse(localStorage.getItem(WEATHER)) || {}; } catch { return {}; } };
// 도시 하나의 예보. 세 시간 안에 받은 것은 다시 묻지 않고, 실패하면 지난 예보를 씁니다.
async function forecast(city) {
  const saved = readCache()[city];
  if (saved && Date.now() - saved.at < FRESH) return saved.data;
  try {
    const response = await fetch(weatherUrl(city), { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('날씨');
    const data = await response.json();
    try { localStorage.setItem(WEATHER, JSON.stringify({ ...readCache(), [city]: { at: Date.now(), data } })); } catch { /* 캐시는 없어도 됩니다 */ }
    return data;
  } catch { return saved?.data || null; }
}

export function mount(root, ctx) {
  const page = el('div', { className: 'page home' });
  const weather = el('div', { className: 'home-weather', hidden: true });
  let state = ctx.store.get();
  let drawnFor = '';
  let weatherFor = '';
  let todoSheet = null;
  root.append(page);

  function focusDate() {
    const { phase, dates } = tripPhase(state.trip, state.plans, ctx.today());
    return phase === 'before' ? dates[0] : ctx.today();
  }
  const addPlan = () => openForm('plan-form', 'openPlanForm', ctx, { defaults: { date: focusDate() } });
  const addExpense = () => openForm('expense-form', 'openExpenseForm', ctx, { defaults: { date: ctx.today() } });
  // 일정 화면의 그날을 열고 그 일정의 상세를 띄웁니다. 내일 일정은 내일로, 어제 시작해 이어지는 일정은 오늘로 엽니다.
  const openPlan = (item, today) => ctx.nav('plan', { date: item.date > today ? item.date : today, item: item.id });

  function hero({ dates, phase, daysLeft, day }) {
    const big = phase === 'before' ? `D-${daysLeft}` : phase === 'during' ? `${day}일차` : phase === 'after' ? '다녀왔어요' : '';
    const cities = cityNames(dates, state.plans);
    const { sync } = state;
    const bad = sync.state === 'error' || sync.state === 'auth';
    const nights = dates.length > 1 ? daysBetween(dates[0], dates.at(-1)) : 0;
    return el('header', { className: `home-hero${phase === 'during' ? ' home-hero-during' : ''}` },
      el('div', { className: 'home-hero-text' },
        sync.state !== 'saved' && sync.state !== 'syncing' && el('button', { type: 'button', className: `home-sync${bad ? ' home-sync-bad' : ''}`, dataset: { key: 'sync' }, onclick: () => ctx.nav(sync.state === 'auth' ? 'login' : 'settings') }, icon(bad ? 'info' : 'cloud', 18), el('span', { textContent: sync.message })),
        big && el('p', { className: 'home-day num', textContent: big }),
        el('h1', { textContent: state.trip.title }),
        el('p', { className: 'home-dates num', textContent: !dates.length ? '언제 떠나는지 정하면 날짜별로 채울 수 있어요.' : nights ? `${short(dates[0])} – ${short(dates.at(-1))} · ${nights}박 ${nights + 1}일` : short(dates[0]) }),
        cities.length > 0 && el('p', { className: 'home-cities', textContent: cities.join(' · ') })),
      el('img', { className: 'home-scene', src: SCENE, alt: '' }));
  }

  const quick = () => el('div', { className: 'home-quick' },
    button('일정 추가', { iconName: 'plus', dataset: { key: 'add-plan' }, onclick: addPlan }),
    button('지출 적기', { kind: 'ghost', iconName: 'wallet', dataset: { key: 'add-expense' }, onclick: addExpense }));

  function focusCard(label, item, today) {
    const where = place(item);
    const until = label === '지금' && item.endTime ? ` · ${item.endTime}까지` : '';
    return el('article', { className: 'home-focus' },
      el('p', { className: 'home-focus-when num' }, el('strong', { textContent: label }), ` ${item.date > today ? '내일 ' : ''}${item.time}${until}`),
      el('h3', {}, el('button', { type: 'button', className: 'home-focus-open', dataset: { key: `focus-${item.id}` }, onclick: () => openPlan(item, today) }, el('span', { textContent: item.category === '숙소' ? `${item.title} 체크인` : item.title }), icon('next', 20))),
      where && where !== item.title && el('p', { className: 'home-focus-where', textContent: [where, item.vehicle].filter(Boolean).join(' · ') }),
      el('div', { className: 'home-focus-actions' },
        (item.lat !== null || item.place || item.to) && externalLink(mapsUrl({ ...item, place: item.place || item.to }), '지도에서 보기', { className: 'btn btn-ghost btn-small' }),
        item.link && externalLink(item.link, '예약 확인', { className: 'btn btn-ghost btn-small' }),
        (item.status === '미예약' || item.status === '확인 필요') && badge(item.status, STATUS_TONE[item.status])),
      fileChips(ctx, item));
  }

  function during(today, dates) {
    const { current, next } = nowAndNext(state.plans, today, clock());
    const items = itemsOn(state.plans, today);
    const noBed = today < dates.at(-1) && !stayTonight(state.plans, today) && !items.some((item) => item.endDate > today);
    const time = (item) => (item.date === today ? item.time || '언제든' : (item.endDate === today && item.endTime) || '이어짐');
    return [
      (current || next) && el('section', { className: 'section', attrs: { 'aria-label': '지금과 다음 일정' } }, el('div', { className: 'card' }, current && focusCard('지금', current, today), next && focusCard('다음', next, today))),
      section('오늘 동선', textButton('일정에서 보기', () => ctx.nav('plan', { date: today })),
        items.length ? el('ol', { className: 'card home-route' }, items.map((item) => el('li', { className: item === current ? 'home-route-now' : '' },
          el('button', { type: 'button', className: 'home-route-open', dataset: { key: `route-${item.id}` }, onclick: () => openPlan(item, today) },
            el('span', { className: 'home-route-time num', textContent: time(item) }), icon(PLAN_ICON[item.category], 20),
            el('span', { className: 'home-route-title', textContent: item.category === '숙소' && item.endDate === today ? `${item.title} 체크아웃` : item.title }), icon('next', 18)))))
          : el('p', { className: 'card muted', textContent: '오늘은 정해 둔 일정이 없어요.' }),
        noBed && el('p', { className: 'home-alert' }, icon('bed', 18), '오늘 밤 묵을 곳이 아직 없어요.')),
    ];
  }

  // ── 떠나기 전에 할 일: 줄을 누르면 아직 안 끝난 것만 시트에 모읍니다. 0건인 줄은 그 화면으로 갑니다. ──
  const go = (path, params) => { todoSheet?.close(); ctx.nav(path, params); };
  const openPlanItem = (item) => go('plan', { date: item.date, item: item.id });
  const todoLine = (iconName, title, sub, end, onclick) => el('li', {}, el('button', { type: 'button', onclick }, icon(iconName, 20), el('span', {}, el('strong', { textContent: title }), el('small', { textContent: sub })), end));
  const todoGroup = (title, rows) => rows.length > 0 && el('section', {}, el('h3', { textContent: `${title} ${rows.length}` }), el('ul', {}, rows));
  const openTodo = (title, content, footer) => { todoSheet = openSheet({ title, body: el('div', { className: 'plan-issues' }, content), footer, onclose: () => { todoSheet = null; } }); };
  const lists = () => readinessLists(state.trip, state.plans, state.checks);
  const statusBadge = (item) => badge(item.status, STATUS_TONE[item.status]);

  const bookingSheet = () => openTodo('예약하기', el('ul', {}, lists().booking.map((item) => todoLine(PLAN_ICON[item.category], item.title, `${short(item.date)}${item.time ? ` ${item.time}` : ''}`, statusBadge(item), () => openPlanItem(item)))));
  function lodgingSheet() {
    const { nights, stays } = lists();
    openTodo('묵을 곳', [
      todoGroup('숙소 없는 밤', nights.map(({ from, nights: count }) => todoLine('bed', count > 1 ? `${short(from)}부터 ${count}박` : `${short(from)} 밤`, '눌러서 그날 일정을 봐요', icon('next', 18), () => go('plan', { date: from })))),
      todoGroup('예약 전 숙소', stays.map(({ item, nights: count }) => todoLine('bed', item.title, `${short(item.date)} 체크인 · ${count}박`, statusBadge(item), () => openPlanItem(item)))),
    ].filter(Boolean));
  }
  // 체크는 준비물 화면에서 직접 합니다. 여기서는 남은 것만 보여 줍니다.
  const checksSheet = () => openTodo('준비물', lists().checks.map(({ group, items }) => todoGroup(group, items.map((item) => el('li', { className: 'home-todo-check', textContent: item.title })))),
    button('준비물에서 챙기기', { onclick: () => go('checks') }));

  function before() {
    if (!state.plans.length) return [el('div', { className: 'card home-start' }, emptyState('calendar', '항공편부터 넣어 볼까요?', '항공과 숙소를 넣으면 날짜별 동선과 빈 밤이 보여요.', button('첫 일정 추가', { dataset: { key: 'first' }, onclick: addPlan })))];
    const { booking, nights, unbooked, checks, noChecks } = readiness(state.trip, state.plans, state.checks);
    const todo = (iconName, title, detail, count, unit, go) => {
      const node = row(iconName, title, detail, go);
      node.firstChild.lastChild.before(el('b', { className: `num${count ? ' app-todo' : ''}`, textContent: count ? `${count}${unit}` : '끝' }));
      return node;
    };
    return [section(booking || nights || unbooked || checks || noChecks ? '떠나기 전에 할 일' : '떠날 준비를 마쳤어요', null, el('ul', { className: 'card app-rows' },
      todo('ticket', '예약하기', booking ? '아직 예약하지 않았거나 확인할 일정' : '챙길 예약이 없어요', booking, '건', () => (booking ? bookingSheet() : ctx.nav('plan'))),
      todo('bed', '묵을 곳', [nights && `숙소가 없는 밤 ${nights}박`, unbooked && `${unbooked}박은 아직 예약 전이에요`].filter(Boolean).join(', ') || '모든 밤에 묵을 곳이 있어요', nights + unbooked, '박', () => (nights + unbooked ? lodgingSheet() : ctx.nav('plan'))),
      noChecks ? row('check', '준비물', '추천 목록에서 골라 담아요', () => ctx.nav('checks')) : todo('check', '준비물', checks ? '아직 챙기지 않은 것' : '모두 챙겼어요', checks, '개', () => (checks ? checksSheet() : ctx.nav('checks')))))];
  }

  function after(dates) {
    const top = byCategory(state.expenses)[0];
    const facts = [['다닌 날', `${dates.length}일`], ['일정', `${state.plans.length}건`], ['쓴 돈', state.expenses.length ? formatWon(summarize(state, ctx.today()).spent) : '기록 없음'], top && ['가장 많이 쓴 곳', `${top.key} ${formatWon(top.won)}`]].filter(Boolean);
    return [section('이번 여행은', textButton('일정 돌아보기', () => ctx.nav('plan')), el('dl', { className: 'card home-facts num' }, facts.map(([label, value]) => el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value })))))];
  }

  const none = () => [section('여행 준비', null, el('ul', { className: 'card app-rows' },
    row('calendar', '여행 날짜 정하기', '떠나는 날과 돌아오는 날', () => ctx.nav('settings')),
    row('check', '준비물', '추천 목록에서 골라 담아요', () => ctx.nav('checks')),
    row('compass', '가 볼 곳 둘러보기', '카이로부터 아부심벨까지', () => ctx.nav('places'))))];

  function money(today, phase) {
    const s = summarize(state, today);
    if (phase === 'after' && s.remaining === null) return null;
    const over = s.remaining !== null && s.remaining < 0;
    const notes = phase === 'during' ? [`오늘 ${formatWon(s.todayWon)} 썼어요`, s.perDay !== null && `앞으로 하루 ${formatWon(s.perDay)}`] : [s.remaining !== null && `예산 ${formatWon(s.budget)} 중 ${formatWon(s.spent)} 썼어요`];
    return section('예산', textButton('가계부 보기', () => ctx.nav('money')), el('div', { className: 'card home-money' },
      el('p', { className: 'muted', textContent: s.remaining === null ? '지금까지 쓴 돈' : over ? '예산보다 더 쓴 돈' : '남은 예산' }),
      el('p', { className: `home-money-value num${over ? ' home-over' : ''}`, textContent: formatWon(s.remaining === null ? s.spent : Math.abs(s.remaining)) }),
      plannedLine(s), budgetBar(s),
      el('p', { className: 'home-money-note num', textContent: notes.filter(Boolean).join(' · ') }),
      s.remaining === null && button('예산 정하기', { kind: 'ghost', className: 'btn btn-ghost btn-small', dataset: { key: 'budget' }, onclick: () => ctx.nav('settings') })));
  }

  function bookings(today) {
    const items = upcomingBookings(state.plans, today);
    if (!items.length) return null;
    return section('항공과 숙소', state.plans.some(({ files }) => files?.length) && textButton('서류 보기', () => ctx.nav('files')), el('ul', { className: `home-bookings${items.length === 1 ? ' home-bookings-one' : ''}` }, items.map((item) => {
      const flight = item.category === '항공';
      const detail = flight ? [item.vehicle, item.endTime && `${item.endTime} 도착`] : [`${daysBetween(item.date, item.endDate || addDays(item.date, 1))}박`, item.city || item.place];
      return el('li', {}, el('button', { type: 'button', className: 'card home-booking', dataset: { key: `book-${item.id}` }, onclick: () => ctx.nav('plan', { date: item.date }) },
        el('span', { className: 'home-booking-top' }, icon(PLAN_ICON[item.category], 20), el('span', { className: 'num', textContent: `${short(item.date)}${item.time ? ` ${item.time}` : ''}` }), badge(item.status, STATUS_TONE[item.status])),
        el('strong', { textContent: (flight && place(item)) || item.title }),
        el('small', { className: 'num', textContent: detail.filter(Boolean).join(' · ') })));
    })));
  }

  // 한 번에 한 도시씩 순서대로 묻습니다(많아야 이틀, 두 도시).
  async function loadWeather(days, today) {
    const key = JSON.stringify([days, today]);
    if (key === weatherFor) return;
    weatherFor = key;
    weather.hidden = true;
    const known = [];
    for (const { city, date } of days) {
      const day = readForecast(await forecast(city), date);
      if (weatherFor !== key) return;
      if (day) known.push({ city, date, day });
    }
    if (!known.length) return;
    const name = (date) => (date === today ? '오늘' : date === addDays(today, 1) ? '내일' : short(date));
    weather.replaceChildren(el('ul', { className: 'card home-days' }, known.map(({ city, date, day }) => el('li', {}, icon(day.label === '맑음' ? 'sun' : 'cloud', 24),
      el('div', {}, el('span', { className: 'num', textContent: `${name(date)} ${city}` }), el('strong', { className: 'num', textContent: `${day.label} ${day.high}° / ${day.low}°` }))))),
    externalLink('https://open-meteo.com/', '날씨 자료 Open-Meteo', { className: 'home-credit' }));
    weather.hidden = false;
  }

  function signature(today) {
    const { current, next } = nowAndNext(state.plans, today, clock());
    return [today, current?.id, next?.id].join('|');
  }

  function draw() {
    const today = ctx.today();
    const now = tripPhase(state.trip, state.plans, today);
    drawnFor = signature(today);
    const focused = document.activeElement?.dataset?.key;
    const scrolled = page.querySelector('.home-bookings')?.scrollLeft || 0;
    const top = scrollY;
    const main = { none, before, during: () => during(today, now.dates), after: () => after(now.dates) }[now.phase]();
    page.replaceChildren(...[hero(now), quick(), weather, ...main, now.phase !== 'after' && bookings(today), money(today, now.phase)].filter(Boolean));
    const list = page.querySelector('.home-bookings');
    if (list) list.scrollLeft = scrolled;
    if (scrollY !== top) scrollTo(0, top);
    if (focused && !document.querySelector('dialog[open]')) page.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    loadWeather(weatherDays(now, state.plans, today), today);
  }

  draw();
  const timer = setInterval(() => { if (drawnFor !== signature(ctx.today())) draw(); }, 30000);
  return { update(next) { state = next; draw(); }, destroy() { clearInterval(timer); weatherFor = ''; todoSheet?.close(); } };
}

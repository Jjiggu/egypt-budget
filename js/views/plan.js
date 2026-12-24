// 일정: 지도 + 날짜 탭 + 그날의 타임라인. 날짜가 null 이면 «전체» 보기입니다.
import { PLAN_STATUSES, addDays, dayLabel, toWon, tripDates } from '../model.js';
import { PLAN_ICON, STATUS_TONE, badge, button, chips, el, emptyState, externalLink, formatMoney, formatWon, icon, iconButton, mapsUrl, openSheet, toast } from '../ui.js';
import * as logic from '../logic/plan.js';
import { nowAndNext } from '../logic/home.js';
import { createMap } from '../map.js';
import { openPlanForm } from './plan-form.js';
import { fileChips, fileSection } from './file-viewer.js';

const EXPENSE_CATEGORY = { 항공: '교통', 이동: '교통', 숙소: '숙소', 관광: '입장료', 투어: '입장료', 식사: '식비', 기타: '기타' };
const LODGING_STAGE = { start: '체크인', middle: '숙박 중', end: '체크아웃' };
const MAP_SIZE = 'egypt-trip-v2:map';
// 화면을 오가도 이번에 고른 지도 크기를 지킵니다. 접어 둔 것은 앱을 다시 열어도 접어 둡니다.
let mapSize = (() => { try { return localStorage.getItem(MAP_SIZE) === 'folded' ? 'folded' : 'normal'; } catch { return 'normal'; } })();

const clock = () => new Date().toTimeString().slice(0, 5);
const timeRange = (item) => [item.time, item.endTime].filter(Boolean).join(' – ');
const shortDate = (date) => { const { short, weekday } = dayLabel(date, date); return `${short} ${weekday}`; };

export function mount(root, ctx, params = {}) {
  let state = ctx.store.get();
  let dates = tripDates(state.trip, state.plans);
  let date = logic.initialDate(dates, ctx.today(), params.date);
  let centers = new Map(), shownDay = ctx.today();
  let map = null, mapKey = '', picked = null, detail = null, issues = null, destroyed = false, shownNow = '';

  // ── 틀 ──
  const issueButton = el('button', { type: 'button', className: 'plan-issue-btn', onclick: openIssues });
  const mapRoot = el('div', { className: 'plan-map' });
  const mapEmpty = el('p', { className: 'plan-map-empty', textContent: '이날은 지도에 표시할 위치가 없어요' });
  const foldButton = button('', { kind: 'ghost', className: 'plan-map-tool', onclick: () => setMapSize(mapSize === 'folded' ? 'normal' : 'folded') });
  const growButton = button('', { kind: 'ghost', className: 'plan-map-tool', onclick: () => setMapSize(mapSize === 'large' ? 'normal' : 'large') });
  const mapArea = el('section', { className: 'plan-map-area', attrs: { 'aria-label': '지도' } }, el('div', { className: 'plan-map-frame' }, mapRoot, mapEmpty), el('div', { className: 'plan-map-tools' }, growButton, foldButton));
  const tabs = el('div', { className: 'plan-tabs-scroll' });
  const tabBar = el('nav', { className: 'plan-tabs', attrs: { 'aria-label': '날짜' } }, tabs);
  const body = el('div', { className: 'plan-body' });
  const layout = el('div', { className: 'plan-layout' }, mapArea, tabBar, body);
  const addButton = button('일정 추가', { iconName: 'plus', className: 'btn btn-primary plan-add', onclick: () => add() });
  const page = el('div', { className: 'page plan' }, el('header', { className: 'page-head' }, el('h1', { textContent: '일정' }), issueButton), layout, addButton);
  root.append(page);

  // ── 동작 ──
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollTo = (node, block = 'start') => node?.scrollIntoView({ block, behavior: calm() ? 'auto' : 'smooth' });
  const add = (defaults = {}) => openPlanForm(ctx, { defaults: { ...(date && { date }), ...defaults }, onsaved: (item) => { if (date !== null && date !== item.date) select(item.date); } });

  function select(next, { keepScroll = false } = {}) {
    date = next;
    picked = null;
    render();
    // 탭이 위에 붙은 채로 날짜를 바꾸면 새 날의 처음부터 보여 줍니다.
    if (!keepScroll && tabBar.getBoundingClientRect().top <= 1) window.scrollBy(0, body.getBoundingClientRect().top - tabBar.offsetHeight);
  }

  function setMapSize(next) {
    mapSize = next;
    try { localStorage.setItem(MAP_SIZE, next === 'folded' ? 'folded' : 'normal'); } catch { /* 기억만 못 할 뿐 */ }
    mapArea.dataset.size = next;
    foldButton.textContent = next === 'folded' ? '지도 보기' : '접기';
    foldButton.setAttribute('aria-expanded', String(next !== 'folded'));
    growButton.textContent = next === 'large' ? '작게' : '크게';
    growButton.hidden = next === 'folded';
    if (next !== 'folded' && !map && state.plans.length) { map = createMap(mapRoot, { onpick: pickPin }); mapKey = ''; drawMap(); }
    map?.setFree(next === 'large');
  }

  // id 는 핀이나 일정입니다. 도시로 묶인 핀을 누르면 묶인 일정이 모두 표시됩니다.
  const isPicked = ({ pin, item }) => picked !== null && (pin === picked || item === picked);
  function highlight(id) {
    picked = id;
    body.querySelectorAll('[data-pin]').forEach((node) => node.classList.toggle('is-picked', isPicked(node.dataset)));
  }
  function pickPin(id) {
    highlight(id);
    map.focus(id);
    scrollTo(body.querySelector(`[data-pin="${CSS.escape(id)}"]`), 'nearest');
  }
  function showOnMap(id, pin = id) {
    if (mapSize === 'folded') setMapSize('normal');
    highlight(id);
    map.focus(pin);
    scrollTo(mapArea, 'nearest');
  }

  // ── 그리기 ──
  function pins() {
    if (date !== null) return logic.dayPins(logic.itemsOn(state.plans, date), centers);
    const points = logic.cityStops(dates, state.plans, centers).map((stop, index) => stop.point && { id: `stop-${index}`, ...stop.point, label: String(index + 1), title: stop.city, tone: 'nile', rough: stop.rough }).filter(Boolean);
    return { points, pinOf: new Map(), fit: points };
  }
  function drawMap() {
    if (!map) return;
    const { points, pinOf, fit } = pins(), key = JSON.stringify([date, points]);
    if (key === mapKey) return;
    mapKey = key;
    const rough = points.some((point) => point.rough);
    mapEmpty.hidden = points.length > 0 && !rough;
    mapEmpty.classList.toggle('is-legend', rough);
    mapEmpty.textContent = rough ? '빈 핀은 대략 위치' : date === null ? '위치를 넣은 일정이 생기면 여기에 보여요' : '이날은 지도에 표시할 위치가 없어요';
    map.setPoints(points, { line: true, fit });
    const pin = pinOf.get(picked)?.id ?? picked;
    if (points.some(({ id }) => id === pin)) map.focus(pin);
  }

  function drawTabs() {
    const left = tabs.scrollLeft;
    const tab = (value, top, bottom, label) => el('button', { type: 'button', className: 'plan-tab', onclick: () => select(value), dataset: { key: `tab-${value}` }, attrs: { 'aria-current': value === date ? 'date' : null, 'aria-label': label } }, el('strong', { textContent: top }), el('span', { textContent: bottom }));
    tabs.replaceChildren(tab(null, '전체', `${dates.length}일`, '전체 일정'), ...dates.map((value) => {
      const { day, short, weekday } = dayLabel(value, dates[0]);
      return tab(value, `${day}일차`, value === ctx.today() ? '오늘' : `${short} ${weekday}`, `${day}일차 ${short} ${weekday}요일${value === ctx.today() ? ' 오늘' : ''}`);
    }));
    tabs.scrollLeft = left;
    const current = tabs.querySelector('[aria-current]');
    if (current && (current.offsetLeft < tabs.scrollLeft || current.offsetLeft + current.offsetWidth > tabs.scrollLeft + tabs.clientWidth)) tabs.scrollLeft = current.offsetLeft - tabs.clientWidth / 2 + current.offsetWidth / 2;
  }

  function moneyLine() {
    const estimate = logic.estimateOn(state.plans, state.trip.rates, date), spent = logic.spentOn(state.expenses, date);
    const expected = estimate.priced ? formatWon(estimate.won) : estimate.undecided ? '미정' : '없음';
    return el('button', { type: 'button', className: 'plan-money-line num', onclick: () => ctx.nav('money', date ? { date } : {}) },
      el('span', {}, '예상 ', el('strong', { textContent: expected }), estimate.priced > 0 && estimate.undecided > 0 && ` · 미정 ${estimate.undecided}건`),
      el('span', {}, '쓴 돈 ', el('strong', { textContent: spent.count ? formatWon(spent.won) : '없음' })), icon('next', 18));
  }

  const cost = (item, prefix = '예상 ') => (item.amount === null ? null : el('span', { className: 'num' }, `${prefix}${formatMoney(item.amount, item.currency)}`, item.currency !== 'KRW' && el('small', { textContent: ` 약 ${formatWon(toWon(item.amount, item.currency, state.trip.rates))}` })));
  const statusBadge = (item) => item.status !== '예약 불필요' && badge(item.status, STATUS_TONE[item.status]);

  function route(item, stage) {
    const end = (place, time, day) => el('div', { className: 'plan-route-end' }, el('strong', { textContent: place || '미정' }), el('span', { className: 'num', textContent: [time || '시각 미정', day].filter(Boolean).join(' ') }));
    const later = item.endDate ? `+${logic.nightsOf(item)}일` : '';
    return el('div', { className: 'plan-route' }, end(item.from, item.time, stage === 'end' ? shortDate(item.date) : ''), el('span', { className: 'plan-route-line' }, icon(PLAN_ICON[item.category], 20)), end(item.to, item.endTime, stage === 'end' ? '' : later));
  }

  function card(item, on, reorder) {
    const stage = logic.stageOn(item, on), move = logic.isMove(item.category), later = stage === 'middle' || stage === 'end';
    const label = item.category === '숙소' ? LODGING_STAGE[stage || 'start'] : move ? (stage === 'end' ? '도착' : stage === 'middle' ? '이동 중' : item.category) : later ? `${item.category} 이어짐` : item.category;
    const when = item.category === '숙소' ? (stage === 'middle' ? '' : stage === 'end' ? item.endTime : item.time) : move ? '' : later ? (stage === 'end' && item.endTime ? `${item.endTime}까지` : '') : timeRange(item);
    const title = el('button', { type: 'button', className: 'plan-card-open', textContent: item.title, onclick: () => openDetail(item.id), dataset: { key: `card-${item.id}` } });
    const place = [item.place, item.city].filter(Boolean).join(' · ');
    const showRoute = move && (item.from || item.to);
    return el('article', { className: `plan-card${showRoute ? ' plan-ticket' : ''}${later && !move ? ' plan-card-quiet' : ''}` },
      el('div', { className: 'plan-card-top' }, when && el('strong', { className: 'num', textContent: when }), el('span', { textContent: label }), move && item.vehicle && el('span', { className: 'plan-vehicle', textContent: item.vehicle }), !later && statusBadge(item)),
      showRoute && route(item, stage),
      el('h3', {}, title),
      place && !move && stage !== 'middle' && el('p', { className: 'plan-place', textContent: place }),
      !later && (item.amount !== null || item.link) && el('div', { className: 'plan-card-foot' }, cost(item), item.link && externalLink(item.link, '예약 보기', { className: 'plan-link' })),
      !later && item.note && el('p', { className: 'plan-note', textContent: item.note }),
      fileChips(ctx, item),
      reorder && el('div', { className: 'plan-order' }, el('span', { textContent: '시각 미정' }),
        ...[[-1, '위로'], [1, '아래로']].map(([step, text]) => iconButton('down', `${item.title} ${text}`, { className: `icon-btn${step < 0 ? ' plan-up' : ''}`, disabled: reorder.index + step < 0 || reorder.index + step >= reorder.count, dataset: { key: `order${step}-${item.id}` }, onclick: () => reorderItem(item.id, step) }))));
  }
  function reorderItem(id, step) {
    for (const item of logic.moveUntimed(state.plans, date, id, step)) ctx.store.put('plans', item);
    const key = (value) => body.querySelector(`[data-key="${CSS.escape(`order${value}-${id}`)}"]`);
    (key(step)?.disabled ? key(-step) : key(step))?.focus();
  }

  // 오늘이면 지금 하는 일정과 다음 일정(홈과 같은 판단). 다른 날은 없음.
  const nowOn = (day) => (day === ctx.today() ? nowAndNext(state.plans, day, clock()) : { current: null, next: null });
  const nowKey = ({ current, next }) => `${current?.id}|${next?.id}`;

  function dayView() {
    const now = nowOn(date);
    shownNow = nowKey(now);
    const items = logic.itemsOn(state.plans, date), { pinOf } = logic.dayPins(items, centers), untimed = logic.untimedOn(state.plans, date);
    const { day, short, weekday } = dayLabel(date, dates[0]);
    const clashes = new Set(logic.overlapsOn(state.plans, date).map(({ b }) => b.id));
    const noBed = state.plans.length > 0 && logic.nightsWithoutLodging(state.trip, state.plans).includes(date);
    const rows = items.flatMap((item, index) => {
      const pin = pinOf.get(item.id), before = items[index - 1];
      const km = before && logic.hasPoint(before) && logic.hasPoint(item) ? logic.distanceKm(before, item) : 0;
      const between = km >= 0.03 && el('li', { className: 'plan-gap' }, el('span', { className: 'num', textContent: `직선 약 ${logic.formatDistance(km)}` }), externalLink(logic.directionsUrl(before, item), '길찾기', { attrs: { 'aria-label': `${before.title}에서 ${item.title}까지 길찾기` } }));
      const marker = pin
        ? el('button', { type: 'button', className: `plan-dot plan-dot-${pin.tone}${pin.rough ? ' plan-dot-rough' : ''} num`, onclick: () => showOnMap(item.id, pin.id), dataset: { key: `dot-${item.id}` }, attrs: { 'aria-label': `${pin.label}번 ${item.title} ${pin.rough ? '대략 위치 ' : ''}지도에서 보기` } }, el('span', { textContent: pin.label }))
        : el('span', { className: 'plan-dot' }, el('span', {}, icon(PLAN_ICON[item.category], 16)));
      const place = untimed.findIndex(({ id }) => id === item.id);
      const tag = item.id === now.current?.id ? '지금 하는 일정' : item.id === now.next?.id ? '다음 일정' : '';
      return [between, el('li', { className: `plan-row${isPicked({ pin: pin?.id, item: item.id }) ? ' is-picked' : ''}${item.id === now.current?.id ? ' plan-row-now' : ''}`, dataset: { pin: pin?.id || item.id, item: item.id } }, marker, el('div', { className: 'plan-row-main' },
        tag && el('p', { className: 'plan-tag', textContent: tag }), clashes.has(item.id) && el('p', { className: 'plan-clash', textContent: '다른 일정과 시간이 겹쳐요' }), card(item, date, untimed.length > 1 && place >= 0 && { index: place, count: untimed.length })))];
    });
    return [
      el('div', { className: 'plan-day-head' }, el('h2', {}, `${day}일차`, el('span', { textContent: `${short} ${weekday}` })), el('p', { className: 'muted', textContent: logic.citiesOn(state.plans, date).join(' · ') })),
      moneyLine(),
      items.length ? el('ol', { className: 'plan-line' }, rows) : emptyState('calendar', '아직 비어 있는 날이에요', '가고 싶은 곳이나 이동편을 넣어 보세요.', button('이날 일정 추가', { iconName: 'plus', onclick: () => add() })),
      noBed && el('button', { type: 'button', className: 'plan-bed', onclick: () => add({ category: '숙소', date, endDate: addDays(date, 1) }) }, icon('bed', 20), el('span', { textContent: '이날 밤 숙소가 없어요' }), el('strong', { textContent: '추가' })),
    ];
  }

  function overview() {
    const stops = logic.cityStops(dates, state.plans, centers);
    const dayRow = (value) => {
      const { day, short, weekday } = dayLabel(value, dates[0]);
      const items = logic.itemsOn(state.plans, value).filter((item) => logic.stageOn(item, value) !== 'middle');
      const cities = logic.citiesOn(state.plans, value);
      return el('li', {}, el('button', { type: 'button', className: 'plan-over-day', onclick: () => select(value), dataset: { key: `day-${value}` } },
        el('span', { className: 'plan-over-date' }, el('strong', { textContent: `${day}일차` }), el('span', { textContent: value === ctx.today() ? '오늘' : `${short} ${weekday}` })),
        el('span', { className: 'plan-over-items' }, items.length ? items.slice(0, 4).map((item) => el('span', {}, icon(PLAN_ICON[item.category], 16), el('span', { textContent: `${logic.stageOn(item, value) === 'end' ? (item.category === '숙소' ? '체크아웃 ' : logic.isMove(item.category) ? '도착 ' : '') : item.time ? `${item.time} ` : ''}${item.title}` }))) : el('span', { className: 'muted', textContent: '아직 비어 있어요' }), items.length > 4 && el('span', { className: 'muted', textContent: `외 ${items.length - 4}개` }), cities.length > 1 && el('span', { className: 'muted' }, icon('pin', 16), cities.join(' · '))),
        icon('next', 18)));
    };
    return [
      el('div', { className: 'plan-day-head' }, el('h2', { textContent: '여행 전체' }), el('p', { className: 'muted', textContent: stops.map(({ city }) => city).filter(Boolean).join(' → ') })),
      moneyLine(),
      ...stops.flatMap((stop, index) => [
        index > 0 && el('p', { className: 'plan-hop' }, icon('down', 18), el('span', { textContent: `${stops[index - 1].city || '도시 미정'}에서 ${stop.city}까지` }), stops[index - 1].point && stop.point && !stops[index - 1].rough && !stop.rough && el('span', { className: 'num', textContent: `직선 약 ${logic.formatDistance(logic.distanceKm(stops[index - 1].point, stop.point))}` })),
        el('section', { className: `plan-stop${picked === `stop-${index}` ? ' is-picked' : ''}`, dataset: { pin: `stop-${index}` } },
        el('header', { className: 'plan-stop-head' },
          stop.point ? el('button', { type: 'button', className: `plan-dot plan-dot-nile${stop.rough ? ' plan-dot-rough' : ''} num`, onclick: () => showOnMap(`stop-${index}`), dataset: { key: `dot-stop-${index}` }, attrs: { 'aria-label': `${stop.city} 지도에서 보기` } }, el('span', { textContent: index + 1 })) : el('span', { className: 'plan-dot' }, el('span', { textContent: index + 1 })),
          el('h3', { textContent: stop.city || '도시 미정' }), el('span', { className: 'muted', textContent: logic.dayRange(stop.dates, dates[0]) })),
        el('ul', { className: 'plan-over' }, stop.dates.map(dayRow))),
      ]),
    ];
  }

  function render() {
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const blank = !dates.length;
    layout.classList.toggle('is-blank', blank);
    mapArea.hidden = tabBar.hidden = blank || !state.plans.length;
    if (dates.length) tabBar.hidden = false;
    addButton.hidden = blank || (date !== null && !logic.itemsOn(state.plans, date).length); // 빈 날에는 가운데 버튼이 있습니다.
    const { count } = logic.findIssues(state.trip, state.plans);
    issueButton.hidden = !count;
    issueButton.replaceChildren('확인할 일 ', el('strong', { className: 'num', textContent: count }));
    if (blank) {
      body.replaceChildren(emptyState('calendar', '첫 일정을 등록해 보세요', '항공편이나 숙소부터 넣으면 날짜별 동선이 만들어져요.', el('div', { className: 'plan-blank-actions' }, button('일정 등록', { iconName: 'plus', onclick: () => add() }), button('여행 날짜 정하기', { kind: 'ghost', onclick: () => ctx.nav('settings', {}) }))));
    } else {
      drawTabs();
      body.replaceChildren(...(date === null ? overview() : dayView()).filter(Boolean));
      if (state.plans.length && !map) setMapSize(mapSize);
      drawMap();
    }
    if (focused) root.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  // ── 상세 ──
  function openDetail(id) {
    const content = el('div', { className: 'plan-detail' });
    const find = () => state.plans.find((item) => item.id === id);
    const edit = (options) => openPlanForm(ctx, { item: find(), onsaved: (item) => { if (date !== null && !logic.itemsOn([item], date).length) select(item.date); }, ...options });
    const sheet = openSheet({
      title: find().category, body: content, onclose: () => { detail = null; },
      footer: [button('고치기', { kind: 'ghost', iconName: 'edit', onclick: () => edit() }), button('경비로 기록', { iconName: 'wallet', onclick: () => expense({ defaults: expenseDefaults(find()) }) })],
    });
    detail = { sheet, draw };
    draw();

    function draw() {
      const item = find();
      if (!item) { sheet.close(); return; }
      const move = logic.isMove(item.category), linked = state.expenses.filter((entry) => entry.planId === id).sort((a, b) => (a.date < b.date ? -1 : 1));
      const row = (label, value) => value && el('div', {}, el('dt', { textContent: label }), el('dd', {}, value));
      const typed = document.activeElement?.closest?.('.plan-detail .chips') && document.activeElement.value;
      sheet.node.querySelector('h2').textContent = item.category;
      const status = chips(PLAN_STATUSES, { value: item.status, label: '예약 상태', onchange(next) { const result = ctx.store.put('plans', { ...find(), status: next }); toast(result.ok ? '예약 상태를 바꿨어요' : '상태를 바꾸지 못했어요'); } });
      const when = item.category === '숙소'
        ? [`${shortDate(item.date)}${item.time ? ` ${item.time}` : ''} 체크인`, `${shortDate(item.endDate || addDays(item.date, 1))}${item.endTime ? ` ${item.endTime}` : ''} 체크아웃`, `${logic.nightsOf(item)}박`].join(' · ')
        : `${shortDate(item.date)}${item.endDate ? ` – ${shortDate(item.endDate)}` : ''}${!move && item.time ? ` · ${timeRange(item)}` : ''}`;
      const target = { ...item, place: item.place || (move ? item.to : ''), title: [item.title, item.city].filter(Boolean).join(' ') };
      content.replaceChildren(...[
        el('h3', { className: 'plan-detail-title', textContent: item.title }),
        move && (item.from || item.to) && el('div', { className: 'plan-detail-route' }, route(item, null)),
        status,
        el('dl', { className: 'plan-facts' },
          row(item.category === '숙소' ? '숙박' : '날짜', when), row('편명', item.vehicle), row('장소', [item.place, item.city].filter(Boolean).join(' · ')),
          row('예상 비용', cost(item, '') || '미정'), row('낼 수단', item.method), row('메모', item.note)),
        el('div', { className: 'plan-detail-links' },
          !logic.hasPoint(item) && button('정확한 위치 넣기', { kind: 'ghost', iconName: 'pin', className: 'btn btn-ghost btn-small', onclick: () => edit({ locate: true }) }),
          externalLink(mapsUrl(target), '지도 열기', { className: 'btn btn-ghost btn-small' }),
          item.link && externalLink(item.link, '예약 보기', { className: 'btn btn-ghost btn-small' }),
          item.placeId && button('장소 정보', { kind: 'ghost', className: 'btn btn-ghost btn-small', onclick: () => { sheet.close(); ctx.nav('places', { id: item.placeId }); } })),
        fileSection(ctx, item),
        el('section', { className: 'plan-linked' }, el('h4', {}, '이 일정에 쓴 돈', linked.length > 0 && el('strong', { className: 'num', textContent: formatWon(logic.spentOn(linked).won) })),
          linked.length ? el('ul', {}, linked.map((entry) => el('li', {}, el('button', { type: 'button', onclick: () => expense({ item: entry }) }, el('span', { textContent: `${shortDate(entry.date)} ${entry.note || entry.category}` }), el('span', { className: 'num', textContent: formatMoney(entry.amount, entry.currency) }))))) : el('p', { className: 'muted', textContent: '아직 기록한 지출이 없어요' })),
        button('일정 삭제', { kind: 'danger', iconName: 'trash', className: 'btn btn-danger btn-small', onclick: () => { sheet.close(); ctx.store.remove('plans', id); toast('일정을 삭제했어요', { action: '되돌리기', onaction: () => ctx.store.put('plans', item) }); } }),
      ].filter(Boolean));
      if (typed) status.querySelector('input:checked')?.focus({ preventScroll: true });
    }
  }
  const expenseDefaults = (item) => ({ planId: item.id, date: ctx.today(), category: EXPENSE_CATEGORY[item.category], note: item.title }); // 금액은 지출 시트가 planId 로 남은 금액을 채웁니다.
  async function expense(options) {
    try { (await import('./expense-form.js')).openExpenseForm(ctx, options); } catch { toast('지출 기록을 열지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
  }

  // ── 확인할 일 ──
  function openIssues() {
    const content = el('div', { className: 'plan-issues' });
    const sheet = openSheet({ title: '확인할 일', body: content, onclose: () => { issues = null; } });
    issues = { sheet, draw };
    draw();
    function draw() {
      const { booking, nights, overlaps, count } = logic.findIssues(state.trip, state.plans);
      if (!count) { content.replaceChildren(emptyState('check', '모두 챙겼어요', '예약, 숙소, 시간 겹침에서 남은 것이 없어요.')); return; }
      const go = (value, id) => { sheet.close(); select(value, { keepScroll: true }); highlight(id); scrollTo(body.querySelector(`[data-item="${CSS.escape(id)}"]`), 'center'); };
      const line = (iconName, title, sub, end, onclick) => el('li', {}, el('button', { type: 'button', onclick }, icon(iconName, 20), el('span', {}, el('strong', { textContent: title }), el('small', { textContent: sub })), end));
      const group = (title, rows) => rows.length > 0 && el('section', {}, el('h3', { textContent: `${title} ${rows.length}` }), el('ul', {}, rows));
      content.replaceChildren(...[
        group('시간이 겹쳐요', overlaps.map(({ date: on, a, b }) => line('info', `${a.title}, ${b.title}`, shortDate(on), icon('next', 18), () => go(on, b.id)))),
        group('숙소 없는 밤', nights.map(({ from, until, nights: count }) => line('bed', count > 1 ? `${shortDate(from)}부터 ${count}박` : `${shortDate(from)} 밤`, '눌러서 숙소를 추가해요', icon('plus', 18), () => { sheet.close(); add({ category: '숙소', date: from, endDate: until }); }))),
        group('예약 확인', booking.map((item) => line(PLAN_ICON[item.category], item.title, `${shortDate(item.date)}${item.time ? ` ${item.time}` : ''}`, badge(item.status, STATUS_TONE[item.status]), () => go(item.date, item.id)))),
      ].filter(Boolean));
    }
  }

  setMapSize(mapSize);
  render();
  if (state.plans.some(({ id }) => id === params.item)) openDetail(params.item);
  const timer = setInterval(() => { if (!destroyed && date !== null && nowKey(nowOn(date)) !== shownNow) render(); }, 30000); // 시간이 지나 «지금» 이 바뀌면 다시 그립니다 // 홈에서 일정을 눌러 들어온 경우
  import('../data/places.js').then(({ PLACES }) => { centers = logic.cityCenters(PLACES); if (!destroyed) render(); }, () => { /* 도시 중심을 몰라도 정확한 핀은 그립니다 */ });
  return {
    update(next) {
      if (destroyed) return;
      const today = ctx.today(), changed = logic.needsRedraw({ ...state, today: shownDay }, { ...next, today });
      state = next;
      shownDay = today;
      if (!changed) return;
      dates = tripDates(state.trip, state.plans);
      if (date !== null && !dates.includes(date)) date = null;
      render();
      detail?.draw();
      issues?.draw();
    },
    destroy() { destroyed = true; clearInterval(timer); map?.destroy(); detail?.sheet.close(); issues?.sheet.close(); page.remove(); },
  };
}

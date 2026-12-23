// 장소: 찾기 → 목록·지도 → 상세 시트 → 일정에 넣기.
import { CITIES, KINDS, PLACES } from '../data/places.js';
import { durationText, filterPlaces, planDefaults, plannedDays, plannedText, shortDate } from '../logic/places.js';
import { createMap } from '../map.js';
import { dayLabel, tripDates } from '../model.js';
import { button, chips, el, emptyState, externalLink, formatMoney, icon, iconButton, mapsUrl, newId, openSheet, select, toast } from '../ui.js';
import { openPlanForm } from './plan-form.js';

// 직접 그린 48x48 그림. [진한 면, 옅은 면]
const ART = {
  pyramid: ['M4 40 20 14l16 26z', 'M28 27l6-9 12 22H36z'],
  step: ['M8 40v-6h32v6zM17 28v-6h14v6zM21 22v-5h6v5z', 'M12 34v-6h24v6z'],
  temple: ['M6 40V23h9v17zM33 40V23h9v17z', 'M4 23v-5h40v5zM20 40V28h8v12z'],
  terrace: ['M4 40v-6h40v6zM16 22v-5h16v5z', 'M10 34v-5h28v5zM13 29v-7h4v7zM22 29v-7h4v7zM31 29v-7h4v7z'],
  museum: ['M6 20 24 9l18 11zM8 36h32v4H8z', 'M11 22h5v13h-5zM21.500 22h5v13h-5zM32 22h5v13h-5z'],
  mosque: ['M12 40V28a12 11 0 0 1 24 0v12zM23 12h2v6h-2z', 'M5 40V18l2.500-5 2.500 5v22zM38 40V18l2.500-5 2.500 5v22z'],
  church: ['M12 40V24l12-9 12 9v16H28v-8a4 4 0 0 0-8 0v8zM23 5h2v3h3v2h-3v5h-2v-5h-3V8h3z', 'M6 40V28h6v12zM36 40V28h6v12z'],
  gate: ['M8 40V20h32v20H31v-8a7 7 0 0 0-14 0v8z', 'M10 20v-9l3-4 3 4v9zM32 20v-9l3-4 3 4v9z'],
  palace: ['M8 40V24h32v16h-12v-7h-8v7z', 'M19 24V14l5-7 5 7v10zM9 24v-5l3-4 3 4v5zM33 24v-5l3-4 3 4v5z'],
  market: ['M6 20 10 11h28l4 9a4.500 4.500 0 0 1-9 0 4.500 4.500 0 0 1-9 0 4.500 4.500 0 0 1-9 0 4.500 4.500 0 0 1-9 0z', 'M10 28h28v12H10z'],
  view: ['M4 40c6-12 14-16 22-12 6 3 12 6 18 12z', 'M14 26V14h3v12zM30 28V17h3v11zM12 14l3.500-6 3.500 6zM28 17l3.500-6 3.500 6z'],
  statue: ['M18 40V28h-4V20h20v8h-4v12zM19 18v-6a5 5 0 0 1 10 0v6z', 'M10 40v-4h28v4zM15 18l2-9h14l2 9z'],
  colossi: ['M8 40V26h3v-7h6v7h3v14zM28 40V26h3v-7h6v7h3v14z', 'M4 14 12 7h24l8 7v3H4zM20 40V30h8v10z'],
  tomb: ['M2 40 16 16l8 9 8-13 14 28H29V30H19v10z', 'M21 32h6v8h-6z'],
  obelisk: ['M21 34 22.500 11 24 7l1.500 4L27 34z', 'M15 34h18v3H15zM11 37h26v3H11z'],
  boat: ['M6 33h36l-5 7H11zM25 6c9 7 12 15 12 24H25z', 'M23 10v20H11c2-8 6-14 12-20z'],
  dam: ['M4 18h40v5H4zM8 23h6l3 17H6zM21 23h6l2 17H19zM34 23h6l2 17H31z', 'M4 34h40v6H4z'],
  village: ['M5 40V26h13v14zM30 40V24h13v16z', 'M18 40V20a6.500 6.500 0 0 1 13 0v20zM5 26l6.500-5 6.500 5z'],
  volcano: ['M3 40 17 17h7l13 23z', 'M28 24l5-6h4l9 22h-9z'],
  chalk: ['M18 40c0-6 1-9-3-12-6-2-7-12 3-14 8-2 17 1 17 8 0 5-5 5-7 7-2 3-1 7 0 11z', 'M4 40c2-5 7-5 9 0zM33 40c1-7 9-7 11 0z'],
  crystal: ['M18 40V20l6-10 6 10v20z', 'M7 40V29l4-6 5 6v11zM32 40V27l5-6 5 6v13z'],
  cup: ['M10 20h24v8a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10z', 'M34 22h3a5 5 0 0 1 0 10h-4l1-3h3a2 2 0 0 0 0-4h-3zM17 8h2v8h-2zM25 8h2v8h-2z'],
  bowl: ['M6 24h36a18 16 0 0 1-12 15H18A18 16 0 0 1 6 24z', 'M12 22a12 10 0 0 1 24 0z'],
};
const svg = (tag, attrs) => { const node = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value); return node; };
function art(place) {
  const [strong, soft] = ART[place.art];
  const drawing = svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' });
  drawing.append(svg('circle', { cx: 37, cy: 11, r: 5, class: 'places-art-sun' }), svg('path', { d: soft, opacity: .5 }), svg('path', { d: strong }));
  return el('span', { className: 'places-art', dataset: { city: place.city } }, drawing);
}

const priceText = (place) => (place.price ? `${formatMoney(place.price.amount, place.price.currency)}` : '현장 확인');
const byId = new Map(PLACES.map((place) => [place.id, place]));

export function mount(root, ctx, params = {}) {
  let state = ctx.store.get(), planned = new Map(), savedIds = new Set();
  let city = '', kind = '', query = '', onlySaved = false;
  let map = null, mapOpen = false, pickedId = null, shownKey = null, detail = null;

  const savedItem = (id) => state.saved.find(({ placeId }) => placeId === id);
  function toggleSaved(place) {
    const items = state.saved.filter(({ placeId }) => placeId === place.id);
    if (!items.length) {
      const result = ctx.store.put('saved', { id: newId(), placeId: place.id, createdAt: Date.now() });
      toast(result.ok ? '저장했어요' : '저장하지 못했어요');
      return;
    }
    items.forEach(({ id }) => ctx.store.remove('saved', id));
    toast('저장을 풀었어요', { action: '되돌리기', onaction: () => ctx.store.put('saved', items[0]) });
  }
  const heartButton = (place) => iconButton('heart', '', { className: 'icon-btn places-heart', onclick: () => toggleSaved(place) });
  function paintHeart(node, place) {
    const on = Boolean(savedItem(place.id));
    node.setAttribute('aria-pressed', String(on));
    node.setAttribute('aria-label', `${place.name} 저장`);
  }

  // ── 카드: 장소마다 한 번만 만들고 하트와 일정 표시만 바꿉니다. ──
  const cards = new Map();
  function card(place) {
    if (cards.has(place.id)) return cards.get(place.id);
    const plan = el('span', { className: 'places-planned', hidden: true });
    const heart = heartButton(place);
    const node = el('li', { className: 'places-card' },
      el('button', { type: 'button', className: 'places-open', onclick: () => openDetail(place) }, art(place),
        el('span', { className: 'places-text' },
          el('strong', { textContent: place.name }),
          el('small', { textContent: `${place.city} · ${place.kind}` }),
          el('span', { className: 'places-summary', textContent: place.summary }),
          el('span', { className: 'places-facts num' }, el('span', { textContent: durationText(place.minutes) }), el('span', { textContent: place.price ? `입장료 ${priceText(place)}` : '요금 현장 확인' })),
          plan)),
      heart);
    const made = { node, paint() { paintHeart(heart, place); plan.textContent = plannedText(planned.get(place.id)); plan.hidden = !plan.textContent; } };
    made.paint();
    cards.set(place.id, made);
    return made;
  }

  // ── 위쪽: 찾기와 거르기 ──
  const savedButton = el('button', { type: 'button', className: 'places-saved', onclick: () => { onlySaved = !onlySaved; draw(); } }, icon('heart', 18), el('span', { textContent: '저장' }));
  const search = el('input', { type: 'search', className: 'input', placeholder: '이름, 도시로 찾기', autocomplete: 'off', attrs: { 'aria-label': '장소 찾기', enterkeyhint: 'search' }, oninput: () => { query = search.value; draw(); } });
  const cityChips = chips([{ value: '', label: '전체' }, ...CITIES], { value: city, label: '도시', onchange: (value) => { city = value; draw(); } });
  const kindSelect = select([{ value: '', label: '모든 종류' }, ...KINDS], { className: 'places-kind', onchange: () => { kind = kindSelect.value; draw(); } });
  kindSelect.setAttribute('aria-label', '종류');
  const count = el('p', { className: 'muted', attrs: { role: 'status' } });
  const list = el('ul', { className: 'places-list' });
  const empty = el('div');
  const note = el('p', { className: 'muted places-note', textContent: `요금은 외국인 성인 기준이에요. ${shortDate(PLACES[0].checkedOn)}에 확인했고 여행 전에 바뀔 수 있어요.` });
  const mapRoot = el('div', { className: 'places-map' }), mapCard = el('ul', { className: 'places-map-card' });
  const mapPane = el('section', { className: 'places-map-pane', hidden: true, attrs: { 'aria-label': '장소 지도' } }, mapRoot, mapCard);
  const viewButton = el('button', { type: 'button', className: 'places-switch', onclick: () => { mapOpen = !mapOpen; draw(); window.scrollTo({ top: 0 }); } });
  const page = el('div', { className: 'page places-page' },
    el('header', { className: 'page-head' }, el('h1', { textContent: '장소' }), savedButton),
    el('div', { className: 'places-search' }, icon('search', 20), search), cityChips,
    el('div', { className: 'places-bar' }, count, kindSelect), list, empty, mapPane, note, viewButton);
  root.replaceChildren(page);

  function pick(id) {
    pickedId = id;
    map?.focus(id);
    mapCard.replaceChildren(...(id ? [card(byId.get(id)).node] : []));
  }

  function reset() {
    city = kind = query = search.value = kindSelect.value = cityChips.value = '';
    onlySaved = false;
    draw();
  }

  function draw() {
    const found = filterPlaces(PLACES, { city, kind, query, only: onlySaved ? savedIds : null });
    savedButton.setAttribute('aria-pressed', String(onlySaved));
    savedButton.setAttribute('aria-label', `저장한 곳만 보기, ${savedIds.size}곳`);
    savedButton.lastChild.textContent = `저장 ${savedIds.size}`;
    count.textContent = `${found.length}곳`;
    viewButton.replaceChildren(icon(mapOpen ? 'list' : 'pin', 18), mapOpen ? '목록 보기' : '지도 보기');
    page.classList.toggle('is-map', mapOpen);
    mapPane.hidden = !mapOpen;
    list.hidden = mapOpen;
    const none = onlySaved && !savedIds.size;
    empty.replaceChildren(...(found.length ? [] : [emptyState(none ? 'heart' : 'search', none ? '아직 저장한 곳이 없어요' : '맞는 장소가 없어요', none ? '마음에 드는 곳의 하트를 눌러 모아 보세요.' : '다른 이름이나 도시로 찾아보세요.', button('모두 보기', { kind: 'ghost', onclick: reset }))]));

    const key = `${mapOpen}|${found.map(({ id }) => id).join()}`;
    if (key === shownKey) return;
    shownKey = key;
    if (!mapOpen) { mapCard.replaceChildren(); list.replaceChildren(...found.map((place) => card(place).node)); return; }
    list.replaceChildren();
    if (!map) { map = createMap(mapRoot, { onpick: pick }); map.setFree(true); }
    map.setPoints(found.map((place) => ({ id: place.id, lat: place.lat, lng: place.lng, label: '', title: place.name, tone: planned.has(place.id) ? 'night' : 'nile' })));
    pick(found.some(({ id }) => id === pickedId) ? pickedId : null);
  }

  // ── 일정에 넣기: 날짜를 고르면 일정 시트가 열립니다. ──
  function addToPlan(place) {
    const dates = tripDates(state.trip, state.plans);
    if (!dates.length) { openPlanForm(ctx, { defaults: planDefaults(place) }); return; }
    const sheet = openSheet({ title: '언제 갈까요?', body: el('ul', { className: 'places-days' }, dates.map((date) => {
      const label = dayLabel(date, dates[0]);
      const total = state.plans.filter((item) => item.date <= date && date <= (item.endDate || item.date)).length;
      return el('li', {}, el('button', { type: 'button', onclick: () => { sheet.close(); openPlanForm(ctx, { defaults: planDefaults(place, date) }); } },
        el('strong', { textContent: `${label.day}일차` }), el('span', { className: 'num', textContent: `${label.short} ${label.weekday}` }), el('small', { textContent: total ? `일정 ${total}개` : '비어 있음' })));
    })) });
  }

  // ── 상세 시트 ──
  function openDetail(place) {
    if (detail) return;
    const heart = heartButton(place), plan = el('p', { className: 'places-planned', hidden: true });
    const fact = (label, value, extra) => el('div', {}, el('dt', { textContent: label }), el('dd', {}, value, extra && el('small', { textContent: extra })));
    const source = place.official ? '' : '요금이나 시간을 공식 누리집에서 직접 보지 못해 여행 안내 글로 확인했어요.';
    const body = el('div', { className: 'places-detail' },
      el('div', { className: 'places-detail-top' }, art(place), el('div', {}, el('span', { className: 'places-en', textContent: place.nameEn, lang: 'en' }), el('span', { className: 'muted', textContent: `${place.city} · ${place.kind}` }), plan), heart),
      el('p', { textContent: place.summary }),
      el('dl', { className: 'places-info num' },
        fact('입장료', priceText(place), place.price ? '외국인 성인' : ''),
        fact('운영 시간', place.hours || '현장 확인'),
        fact('둘러보는 시간', durationText(place.minutes), '어림한 값')),
      source && el('p', { className: 'places-unofficial', textContent: source }),
      place.tips.length > 0 && el('section', {}, el('h3', { textContent: '알아 둘 점' }), el('ul', { className: 'places-tips' }, place.tips.map((tip) => el('li', { textContent: tip })))),
      el('section', { className: 'places-sources' }, el('h3', { textContent: '출처' }), el('p', { className: 'muted', textContent: `${shortDate(place.checkedOn)}에 확인했어요. 요금과 시간은 여행 전에 바뀔 수 있어요.` }),
        el('ul', {}, place.sources.map(({ label, url }) => el('li', {}, externalLink(url, label))))));
    const sheet = openSheet({ title: place.name, body, onclose: () => { detail = null; }, footer: [
      externalLink(mapsUrl(place), '지도 열기', { className: 'btn btn-ghost' }), button('일정에 넣기', { iconName: 'plus', onclick: () => addToPlan(place) }),
    ] });
    detail = { sheet, paint() { paintHeart(heart, place); plan.textContent = plannedText(planned.get(place.id)); plan.hidden = !plan.textContent; } };
    detail.paint();
  }

  function update(next) {
    const before = [...planned.keys()].sort().join();
    state = next;
    planned = plannedDays(state.trip, state.plans);
    savedIds = new Set(state.saved.map(({ placeId }) => placeId).filter((id) => byId.has(id)));
    if (mapOpen && [...planned.keys()].sort().join() !== before) shownKey = null; // 핀 색을 다시 칠합니다.
    cards.forEach((item) => item.paint());
    detail?.paint();
    draw();
  }
  update(state);
  if (byId.has(params.id)) openDetail(byId.get(params.id));
  return { update, destroy() { detail?.sheet.close(); map?.destroy(); } };
}

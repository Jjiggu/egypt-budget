// 일정 등록·수정 시트. openPlanForm(ctx, { item } | { defaults }) 로 어느 화면에서나 엽니다.
import { CURRENCIES, PAY_METHODS, PLAN_CATEGORIES, PLAN_STATUSES, addDays, daysBetween, isDate } from '../model.js';
import { PLAN_ICON, button, chips, confirmSheet, el, field, formatMoney, icon, newId, openSheet, select, toast } from '../ui.js';
import { parseAmount } from '../logic/money.js';
import { arrivalDate, cityCenters, defaultStatus, fromPhoton, hasHangul, hasPoint, isMove, itemsOn, nearestCity, onlineQuery, openedArrival, parsePoint, planFromForm, priceForPlace, roughCity, searchPlaces, titleKeepsPlace, titleToEdit } from '../logic/plan.js';
import { createMap } from '../map.js';

const KEYS = ['title', 'from', 'to', 'vehicle', 'date', 'time', 'endDate', 'endTime', 'place', 'city', 'currency', 'amount', 'link', 'note'];

function defaultDate(ctx) {
  const { startDate, endDate } = ctx.store.get().trip, today = ctx.today();
  return startDate && !(startDate <= today && today <= (endDate || startDate)) ? startDate : today;
}

// onsaved(item) 는 저장 뒤에 불립니다. focus 는 열자마자 커서를 둘 칸입니다. locate 를 켜면 지도에서 위치를 넣는 곳부터 보여 줍니다. restored 는 확인 없이 닫힌 내용을 다시 열 때만 씁니다.
export function openPlanForm(ctx, { item, defaults = {}, onsaved, focus = '', locate = false, restored = false } = {}) {
  const first = { category: '관광', date: defaultDate(ctx), currency: 'EGP', ...item, ...defaults };
  Object.assign(first, { title: titleToEdit(first) }, isMove(first.category) && { endDate: openedArrival(first).endDate });
  let places = [], cities = [];
  let point = hasPoint(first) ? { lat: first.lat, lng: first.lng } : null;
  let placeId = first.placeId || null;
  let statusTouched = Boolean(first.status), autoPrice = null, map = null, saved = false, asking = false;

  // ── 칸 ──
  const input = (props = {}) => el('input', { type: 'text', autocomplete: 'off', ...props });
  const cityList = el('datalist', { id: 'plan-city-list' });
  const controls = {
    title: input({ maxLength: 80 }), from: input({ maxLength: 80, placeholder: '예: 카이로' }), to: input({ maxLength: 80, placeholder: '예: 룩소르' }), vehicle: input({ maxLength: 80 }),
    date: input({ type: 'date', required: true }), time: input({ type: 'time' }), endDate: input({ type: 'date' }), endTime: input({ type: 'time' }),
    place: input({ placeholder: '이름, 주소, 좌표나 지도 링크' }), city: input({ maxLength: 40, placeholder: '예: 카이로', attrs: { list: cityList.id } }),
    currency: select(CURRENCIES), amount: input({ inputMode: 'decimal', placeholder: '미정' }),
    link: input({ type: 'url', inputMode: 'url', placeholder: 'https://' }), note: el('textarea', { maxLength: 500, rows: 3 }),
  };
  for (const key of KEYS) controls[key].value = first[key] ?? '';
  const errorNodes = {}, slots = {}, labels = {};
  const slot = (key, label, { wide = false, hint } = {}) => {
    const box = field(label, controls[key], { hint });
    labels[key] = box.querySelector('.field-label');
    errorNodes[key] = el('p', { className: 'plan-field-error', id: `plan-error-${key}`, hidden: true });
    return (slots[key] = el('div', { className: `plan-field${wide ? ' field-wide' : ''}` }, box, errorNodes[key]));
  };
  const relabel = (key, label) => { labels[key].firstChild.textContent = label; };

  const kind = chips(PLAN_CATEGORIES.map((value) => ({ value, label: value, iconName: PLAN_ICON[value] })), { value: first.category, label: '일정 종류', onchange: changeKind });
  const status = chips(PLAN_STATUSES, { value: first.status || defaultStatus(first.category), label: '예약 상태', onchange: () => { statusTouched = true; } });
  const pay = chips([{ value: '', label: '미정' }, ...PAY_METHODS], { value: first.method || '', label: '낼 수단' });

  // ── 장소 찾기 ──
  const results = el('ul', { className: 'plan-results field-wide', hidden: true, attrs: { 'aria-label': '장소 찾기 결과' } });
  const resultCount = el('p', { className: 'plan-sr', attrs: { role: 'status' } });
  const resultNote = el('p', { className: 'plan-result-note field-wide', hidden: true });
  const findable = () => !isMove(kind.value) && kind.value !== '숙소';
  const few = (found) => found.length < 3; // 앱 목록이 이보다 적으면 온라인에서 더 찾습니다.
  function showResults(query) {
    const found = findable() ? searchPlaces(places, query) : [], more = findable() && online.query === query ? online.found : [];
    results.hidden = !found.length && !more.length;
    resultCount.textContent = [found.length && `아는 장소 ${found.length}곳`, more.length && `온라인 ${more.length}곳`].filter(Boolean).join(', ') + (results.hidden ? '' : '을 찾았어요');
    const row = (place, isOnline) => el('li', {}, el('button', { type: 'button', className: 'plan-result', onclick: () => choosePlace(place) },
      icon('pin', 20), el('span', {}, el('strong', { textContent: place.name }), el('small', {}, isOnline && el('span', { className: 'badge badge-mute plan-result-online', textContent: '온라인' }),
        [place.city, place.kind, place.price && `입장료 ${formatMoney(place.price.amount, place.price.currency)}`].filter(Boolean).join(' · ')))));
    results.replaceChildren(...found.map((place) => row(place)), ...more.map((place) => row(place, true)));
    const hint = findable() && hasHangul(query) && few(found);
    resultNote.hidden = !more.length && !hint;
    resultNote.replaceChildren(...(more.length ? [el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener noreferrer', textContent: '© OpenStreetMap 기여자' }), ' · Photon'] : hint ? ['목록에 없으면 영어로 쳐 보세요'] : []));
  }
  // 앱 목록이 모자라면 입력이 멈춘 뒤 온라인에서 더 찾습니다. 오프라인이거나 실패하면 앱 목록만 둡니다.
  let online = { query: '', found: [] }, onlineTimer = 0, onlineRequest = null;
  function findOnline(query) {
    clearTimeout(onlineTimer);
    onlineRequest?.abort();
    const url = findable() && navigator.onLine && few(searchPlaces(places, query)) && onlineQuery(query);
    if (!url) return;
    onlineTimer = setTimeout(async () => {
      const request = (onlineRequest = new AbortController());
      try {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) return;
        online = { query, found: fromPhoton(await response.json(), places) };
        if (controls.title.value === query) showResults(query);
      } catch { /* 오프라인·취소·실패 */ }
    }, 450);
  }
  const lookUp = (query) => { showResults(query); findOnline(query); };
  function choosePlace(place) {
    controls.title.value = place.name;
    controls.place.value = place.nameEn || '';
    controls.city.value = place.city || '';
    placeId = place.id || null;
    checkedTitle = place.name;
    const price = priceForPlace({ amount: controls.amount.value, currency: controls.currency.value }, autoPrice, place);
    controls.amount.value = price.amount;
    controls.currency.value = price.currency;
    autoPrice = price.auto;
    unsure = null;
    drawUnsure();
    lookUp('');
    setError('title');
    setPoint(hasPoint(place) ? { lat: place.lat, lng: place.lng } : null, { keepPlace: true });
    refreshMore();
    controls.time.focus({ preventScroll: true });
  }
  controls.title.addEventListener('input', () => lookUp(controls.title.value));

  // 고른 장소와 다른 제목으로 바꾸면 장소 연결을 끊고, 남은 위치·도시·비용이 맞는지 묻습니다.
  let checkedTitle = first.title, unsure = null, asked = false;
  const unsureBox = el('div', { className: 'plan-unsure field-wide', hidden: true, attrs: { role: 'status' } });
  function checkTitle() {
    const title = controls.title.value;
    if (title === checkedTitle || !places.length) return;
    if (unsure && titleKeepsPlace(title, unsure)) { placeId = unsure.id; unsure = null; }
    const place = places.find(({ id }) => id === placeId);
    if (place && !titleKeepsPlace(title, place)) { placeId = null; unsure = place; asked = false; }
    checkedTitle = title;
    drawUnsure();
  }
  function drawUnsure() {
    unsureBox.hidden = !unsure;
    if (!unsure) return;
    const place = unsure, done = () => { unsure = null; drawUnsure(); };
    unsureBox.replaceChildren(el('p', { textContent: `위치가 아직 «${place.name}»이에요.` }), el('div', {},
      button('위치 비우기', { kind: 'ghost', className: 'btn btn-ghost btn-small', onclick: () => {
        if (controls.place.value === (place.nameEn || '')) controls.place.value = '';
        if (controls.city.value === place.city) controls.city.value = '';
        if (autoPrice && controls.amount.value === autoPrice.amount && controls.currency.value === autoPrice.currency) controls.amount.value = '';
        autoPrice = null;
        done();
        setPoint(null);
        refreshMore();
      } }), button('그대로 두기', { kind: 'ghost', className: 'btn btn-ghost btn-small', onclick: done })));
  }
  controls.title.addEventListener('change', checkTitle);

  // ── 지도 위치 ──
  const pinText = el('span', { className: 'plan-pin-text', attrs: { role: 'status' } });
  const pickButton = button('지도에서 찍기', { kind: 'ghost', className: 'btn btn-ghost btn-small', onclick: toggleMap });
  const clearButton = button('핀 빼기', { kind: 'ghost', className: 'btn btn-ghost btn-small', onclick: () => setPoint(null) });
  const mapBox = el('div', { className: 'plan-form-map', hidden: true });
  const pinBox = el('div', { className: 'plan-pin field-wide' }, el('div', { className: 'plan-pin-row' }, icon('pin', 20), pinText, clearButton, pickButton), mapBox);
  function drawPin(refit) {
    pinText.textContent = point ? '지도에 핀이 있어요' : '지도에 핀이 없어요';
    clearButton.hidden = !point;
    pickButton.lastChild.textContent = map ? '지도 접기' : point ? '지도에서 보기' : '지도에서 찍기';
    if (!map) return;
    // 핀이 없으면 적어 둔 도시를, 그것도 없으면 같은 날 다른 일정 쪽을 보여 줍니다.
    const centers = cityCenters(places), center = centers.get(roughCity({ category: kind.value, from: controls.from.value, to: controls.to.value, city: controls.city.value }, centers));
    // 같은 날 다른 일정을 흐린 핀으로 함께 보여 줘 위치를 가늠하게 합니다.
    const around = itemsOn(ctx.store.get().plans, controls.date.value).filter((other) => other.id !== item?.id && hasPoint(other)).map((other) => ({ id: other.id, lat: other.lat, lng: other.lng, label: '', tone: 'mute' }));
    map.setPoints([...(refit && point ? [] : around), ...(point ? [{ id: 'me', ...point, label: '', tone: 'sun' }] : [])], { fit: refit && (!point && center ? [{ ...center, rough: true }] : true) });
  }
  function setPoint(next, { keepPlace = false, refit = true } = {}) {
    point = next;
    if (!keepPlace && !next) placeId = null;
    if (next && !controls.city.value) controls.city.value = nearestCity(next, places);
    drawPin(refit);
  }
  function toggleMap() {
    if (map) { map.destroy(); map = null; mapBox.hidden = true; drawPin(false); return; }
    mapBox.hidden = false;
    map = createMap(mapBox);
    map.setPickMode(true, (next) => setPoint(next, { keepPlace: true, refit: false }));
    drawPin(true);
    mapBox.scrollIntoView({ block: 'nearest' });
  }
  // 붙여 넣은 좌표·지도 링크는 핀으로 바꾸고 칸을 비웁니다.
  function readPlace() {
    const value = controls.place.value.trim(), found = parsePoint(value);
    setError('place');
    if (found) {
      controls.place.value = '';
      placeId = null;
      setPoint(found);
      return true;
    }
    if (/^https?:\/\//i.test(value)) { setError('place', '이 링크에는 좌표가 없어요. 좌표를 복사해 넣거나 지도에서 찍어 주세요.'); return false; }
    return true;
  }
  controls.place.addEventListener('change', readPlace);
  controls.place.addEventListener('paste', () => setTimeout(readPlace));

  // ── 더 적기 ──
  const moreHint = el('small', {});
  const money = el('div', { className: 'plan-money field-wide' }, slot('amount', '예상 비용'), slot('currency', '통화'));
  const extra = el('div', { className: 'fields' }); // 이동의 이름·위치처럼 가끔 쓰는 칸
  const more = el('details', { className: 'plan-more', open: Boolean(item && (item.amount !== null || item.method || item.note || item.link)) },
    el('summary', {}, el('span', { textContent: '더 적기' }), moreHint, icon('down', 20)),
    extra, el('div', { className: 'fields' }, money,
      el('div', { className: 'plan-status field-wide' }, el('p', { className: 'field-label', textContent: '낼 수단' }), pay, el('small', { className: 'muted', textContent: '현장에서 낼 돈이면 골라 두세요. 가계부 예정에서 현금·카드별로 모아 보여 드려요.' })),
      slot('link', '예약 링크', { wide: true }), slot('note', '메모', { wide: true })));
  function refreshMore() {
    const amount = parseAmount(controls.amount.value);
    moreHint.textContent = Number.isFinite(amount) ? `예상 ${formatMoney(amount, controls.currency.value)}${pay.value ? ` · ${pay.value}` : ''}` : '비용, 링크, 메모';
  }
  more.addEventListener('input', refreshMore);

  // ── 종류에 맞춰 칸 배치 ──
  const fields = el('div', { className: 'fields plan-fields' });
  for (const [key, label, options] of [['title', '제목', { wide: true }], ['from', '출발지'], ['to', '도착지'], ['vehicle', '편명', { wide: true }], ['date', '날짜'], ['time', '시각'], ['endDate', '마지막 날짜'], ['endTime', '끝나는 시각'], ['place', '장소', { wide: true }], ['city', '도시', { wide: true }]]) slot(key, label, options);
  const LAYOUT = {
    move: ['from', 'to', 'date', 'time', 'endDate', 'endTime', 'vehicle'],
    stay: ['title', 'date', 'endDate', 'time', 'endTime', 'place', 'city'],
    spot: ['title', 'date', 'time', 'endDate', 'endTime', 'place', 'city'],
  };
  const nodesOf = (key) => (key === 'title' ? [slots.title, unsureBox, results, resultNote, resultCount] : key === 'place' ? [slots.place, pinBox] : [slots[key]]);
  function arrange() {
    const category = kind.value, shape = isMove(category) ? 'move' : category === '숙소' ? 'stay' : 'spot';
    const names = {
      move: { title: '이름', date: '출발 날짜', time: '출발 시각', endDate: '도착 날짜', endTime: '도착 시각', vehicle: category === '항공' ? '편명' : '열차·차편 번호', place: '도착한 곳 위치' },
      stay: { title: '숙소 이름', date: '체크인', endDate: '체크아웃', time: '체크인 시각', endTime: '체크아웃 시각', place: '위치' },
      spot: { title: '어디에 가나요?', date: '날짜', time: '시각', endDate: '마지막 날짜', endTime: '끝나는 시각', place: '위치' },
    }[shape];
    Object.entries(names).forEach(([key, label]) => relabel(key, label));
    controls.title.placeholder = { move: '안 적으면 출발지 → 도착지', stay: '', spot: '장소를 찾거나 직접 적어요' }[shape];
    fields.replaceChildren(...LAYOUT[shape].flatMap(nodesOf), cityList);
    extra.replaceChildren(...(shape === 'move' ? ['title', 'place'].flatMap(nodesOf) : []));
    extra.hidden = shape !== 'move';
    controls.vehicle.placeholder = category === '항공' ? '예: MS123' : '';
    lookUp('');
  }
  function changeKind(next) {
    if (!statusTouched) status.value = defaultStatus(next);
    if (next === '숙소' && !(controls.endDate.value > controls.date.value) && isDate(controls.date.value)) { controls.endDate.value = addDays(controls.date.value, 1); autoEnd = true; }
    else if (next !== '숙소' && autoEnd) { controls.endDate.value = ''; autoEnd = false; }
    clearErrors();
    arrange();
    guessArrival();
  }
  // 시작 날짜를 옮기면 여러 날 일정의 길이를 그대로 옮깁니다.
  let autoEnd = isMove(first.category) && openedArrival(first).auto, lastDate = controls.date.value;
  controls.date.addEventListener('change', () => {
    const { date, endDate } = controls;
    if (!isDate(date.value)) return;
    if (isDate(lastDate) && isDate(endDate.value)) endDate.value = addDays(date.value, Math.max(0, daysBetween(lastDate, endDate.value)));
    lastDate = date.value;
    endDate.min = date.value;
    guessArrival();
    if (map) drawPin(false);
  });
  // 도착이 더 일러 다음 날로 넣었으면 칸 바로 아래에 알립니다. 시차가 있는 국제선은 같은 날로 바꿀 수 있습니다.
  const nextDayNote = el('p', { className: 'plan-next-day', hidden: true, attrs: { role: 'status' } });
  slots.endDate.append(nextDayNote);
  const guessArrival = () => {
    const move = isMove(kind.value);
    if (move && isDate(controls.date.value)) {
      autoEnd ||= !controls.endDate.value;
      controls.endDate.value = arrivalDate({ date: controls.date.value, endDate: controls.endDate.value, time: controls.time.value, endTime: controls.endTime.value, auto: autoEnd });
    }
    nextDayNote.hidden = !(move && autoEnd && controls.endDate.value);
    nextDayNote.textContent = nextDayNote.hidden ? '' : '다음 날로 넣었어요. 같은 날 도착이면 바꿔 주세요.';
  };
  controls.endDate.addEventListener('change', () => { autoEnd = false; guessArrival(); });
  controls.time.addEventListener('change', guessArrival);
  controls.endTime.addEventListener('change', guessArrival);

  // ── 오류 ──
  function setError(key, message = '') {
    const node = errorNodes[key];
    if (!node) return;
    node.textContent = message;
    node.hidden = !message;
    if (message) { controls[key].setAttribute('aria-invalid', 'true'); controls[key].setAttribute('aria-describedby', node.id); } else { controls[key].removeAttribute('aria-invalid'); controls[key].removeAttribute('aria-describedby'); }
  }
  const formError = el('p', { className: 'form-error', attrs: { role: 'alert' } });
  function clearErrors() { Object.keys(errorNodes).forEach((key) => setError(key)); formError.textContent = ''; }
  function showErrors(errors) {
    clearErrors();
    const rest = [];
    for (const [key, message] of Object.entries(errors)) errorNodes[key]?.isConnected ? setError(key, message) : rest.push(message);
    formError.textContent = rest.join(' ');
    const target = form.querySelector('[aria-invalid="true"]');
    if (target && more.contains(target)) more.open = true;
    target?.focus();
  }
  for (const key of KEYS) controls[key].addEventListener('input', () => setError(key));

  // ── 저장·닫기 ──
  const read = () => ({ ...Object.fromEntries(KEYS.map((key) => [key, controls[key].value])), category: kind.value, status: status.value, method: pay.value, lat: point?.lat ?? null, lng: point?.lng ?? null, placeId });
  function save(event) {
    event.preventDefault();
    if (saved) return;
    if (!readPlace()) { if (more.contains(controls.place)) more.open = true; controls.place.focus(); return; }
    checkTitle();
    if (unsure && !asked) { asked = true; unsureBox.scrollIntoView({ block: 'center' }); unsureBox.querySelector('button').focus({ preventScroll: true }); return; }
    guessArrival();
    const { input: next, errors } = planFromForm(read(), cities);
    if (Object.keys(errors).length) { showErrors(errors); return; }
    const result = ctx.store.put('plans', { ...next, files: ctx.store.get().plans.find(({ id }) => id === item?.id)?.files, id: item?.id || newId(), createdAt: item?.createdAt ?? Date.now() });
    if (!result.ok) { showErrors(result.errors); return; }
    saved = true;
    sheet.close();
    toast(item ? '일정을 고쳤어요' : '일정을 등록했어요');
    onsaved?.(result.item);
  }
  const form = el('form', { className: 'plan-form', noValidate: true, id: 'plan-form', onsubmit: save }, kind, fields,
    el('div', { className: 'plan-status' }, el('p', { className: 'field-label', textContent: '예약 상태' }), status), more, formError);
  arrange();
  if (first.category === '숙소' && !controls.endDate.value) changeKind('숙소');
  controls.endDate.min = controls.date.value;
  guessArrival();
  refreshMore();
  drawPin(false);

  const baseline = JSON.stringify(read());
  const dirty = () => !saved && (restored || JSON.stringify(read()) !== baseline);
  const sheet = openSheet({
    title: item ? '일정 고치기' : '일정 등록', body: form,
    footer: el('button', { type: 'submit', className: 'btn btn-primary', textContent: item ? '고친 내용 저장' : '등록하기', attrs: { form: form.id } }),
    onclose() {
      findOnline('');
      map?.destroy();
      // 브라우저가 확인 없이 닫는 경우(뒤로 가기 두 번 등)에도 쓰던 내용을 되살릴 수 있게 합니다.
      if (dirty()) toast('저장하지 않고 닫았어요', { action: '다시 열기', onaction: () => openPlanForm(ctx, { item, defaults: read(), onsaved, restored: true }) });
    },
  });
  kind.querySelector('input:checked')?.parentElement.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (focus) controls[focus].focus();
  async function leave() {
    if (asking) return;
    asking = true;
    const answer = !dirty() || await confirmSheet({ title: '쓰던 내용을 버릴까요?', message: '아직 저장하지 않았어요.', confirmLabel: '버리기' });
    asking = false;
    if (answer) { saved = true; sheet.close(); }
  }
  sheet.node.querySelector('.sheet-head .icon-btn').onclick = leave;
  sheet.node.addEventListener('cancel', (event) => { if (event.target === sheet.node && dirty()) { event.preventDefault(); leave(); } });

  import('../data/places.js').then(({ PLACES, CITIES }) => {
    places = PLACES;
    cities = [...new Set([...(CITIES || []).map((city) => city.name || city), ...PLACES.map(({ city }) => city)])].filter((city) => typeof city === 'string');
    cityList.replaceChildren(...cities.map((city) => el('option', { value: city })));
    if (document.activeElement === controls.title) showResults(controls.title.value);
    // 저장된 비용이 연결된 장소의 요금 그대로면, 장소를 바꿀 때 같이 바뀝니다.
    const price = places.find(({ id }) => id === placeId)?.price;
    if (!autoPrice && price && controls.amount.value === String(price.amount) && controls.currency.value === price.currency) autoPrice = { amount: String(price.amount), currency: price.currency };
  }, () => { /* 장소 목록이 없어도 직접 적어 등록할 수 있습니다. */ }).then(() => {
    if (!locate || !sheet.node.open) return;
    if (more.contains(pinBox)) more.open = true;
    if (!map) toggleMap();
    slots.place.scrollIntoView({ block: 'start' });
  });
  return sheet;
}

import { CHECK_GROUPS, LIMITS } from '../model.js';
import { button, chips, el, emptyState, field, iconButton, newId, openSheet, select, toast } from '../ui.js';
import { keepFocus, removeWithUndo } from './expense-form.js';

// 요금·규정은 바뀌므로 단정하지 않고 «확인하기» 로 둡니다.
const SUGGESTED = {
  필수: ['여권 유효기간 확인하기', '비자 받는 법과 비용 확인하기', '비자 비용으로 쓸 달러 현금', '여행자 보험 가입하기', '여권 사본과 사진', '해외 결제되는 카드 두 장'],
  예약: ['항공권 예약 내역 저장하기', '숙소 바우처 저장하기', '국내 이동편 좌석 확인하기', '투어 만나는 곳 확인하기'],
  전자기기: ['보조 배터리', '플러그 모양(C·F형)과 220V 확인하기'],
  '약·건강': ['상비약(배탈약·진통제)'],
  '세면·화장품': ['자외선 차단제'],
  '옷·신발': ['선글라스', '밤에 입을 겉옷', '편한 운동화'],
  생활용품: ['모래·먼지 막을 마스크와 스카프', '물티슈와 휴지'],
  현지: ['유심이나 이심 준비하기', '오프라인 지도 내려받기', '팁으로 쓸 잔돈 바꾸기', '관광지 운영 시간 확인하기'],
};

function openSuggestions(ctx) {
  const restoreFocus = keepFocus();
  const existing = new Set(ctx.store.get().checks.map(({ title }) => title));
  const groups = Object.entries(SUGGESTED).map(([group, titles]) => [group, titles.filter((title) => !existing.has(title))]).filter(([, titles]) => titles.length);
  if (!groups.length) { toast('추천 항목을 이미 모두 담았어요.'); return; }
  const inputs = [];
  const body = el('div', { className: 'checks-suggest' }, groups.map(([group, titles]) => el('fieldset', {}, el('legend', { textContent: group }), titles.map((title) => {
    const input = el('input', { type: 'checkbox', checked: true, onchange: count });
    inputs.push({ input, group, title });
    return el('label', { className: 'checks-label' }, input, el('span', { textContent: title }));
  }))));
  const submit = button('', { onclick: () => {
    const picked = inputs.filter(({ input }) => input.checked);
    const now = Date.now();
    const failed = picked.filter(({ group, title }, index) => !ctx.store.put('checks', { id: newId(), group, title, done: false, createdAt: now + index }).ok).length;
    sheet.close();
    toast(failed ? `${failed}개를 담지 못했어요.` : `${picked.length}개를 담았어요.`);
  } });
  const all = button('모두 해제', { kind: 'ghost', onclick: () => { const next = !inputs.some(({ input }) => input.checked); inputs.forEach(({ input }) => { input.checked = next; }); count(); } });
  function count() {
    const picked = inputs.filter(({ input }) => input.checked).length;
    submit.textContent = `${picked}개 담기`;
    submit.disabled = !picked;
    all.textContent = picked ? '모두 해제' : '모두 선택';
  }
  count();
  const sheet = openSheet({ title: '추천 준비물', body, footer: [all, submit], onclose: restoreFocus });
}

function openCheckForm(ctx, item) {
  const restoreFocus = keepFocus();
  const title = el('input', { type: 'text', value: item.title, maxLength: LIMITS.checkTitle, autocomplete: 'off' });
  const group = chips(CHECK_GROUPS, { value: item.group, label: '묶음' });
  const error = el('p', { className: 'form-error', attrs: { role: 'alert' } });
  const form = el('form', { id: `check-${item.id}`, className: 'checks-form', noValidate: true, onsubmit: (event) => {
    event.preventDefault();
    // 시트를 연 사이 체크 상태가 바뀌었을 수 있어 최신 항목에 덮어씁니다.
    const latest = ctx.store.get().checks.find(({ id }) => id === item.id) || item;
    const result = ctx.store.put('checks', { ...latest, title: title.value, group: group.value });
    if (result.ok) { sheet.close(); return; }
    error.textContent = Object.values(result.errors)[0];
    title.setAttribute('aria-invalid', 'true');
    title.focus();
  } }, field('내용', title), el('div', {}, el('span', { className: 'field-label', textContent: '묶음' }), group), error);
  const sheet = openSheet({ title: '준비물 고치기', body: form, onclose: restoreFocus, footer: [
    button('삭제', { kind: 'danger', onclick: () => { sheet.close(); removeWithUndo(ctx, 'checks', item, '준비물을 지웠어요.'); } }),
    button('저장', { type: 'submit', attrs: { form: form.id } }),
  ] });
}

export function mount(root, ctx) {
  let checks = ctx.store.get().checks;
  const status = el('p', { className: 'checks-status', attrs: { role: 'status' } });
  const openList = el('div');
  const doneTitle = el('summary');
  const doneList = el('ul', { className: 'card checks-list' });
  const done = el('details', { className: 'checks-done' }, doneTitle, doneList);
  const title = el('input', { type: 'text', className: 'input', placeholder: '챙길 것 적기', maxLength: LIMITS.checkTitle, autocomplete: 'off', attrs: { 'aria-label': '새 준비물', enterkeyhint: 'done' } });
  const group = select(CHECK_GROUPS, { className: 'input', value: '생활용품', attrs: { 'aria-label': '묶음' } });
  group.value = '생활용품';
  const add = el('form', { className: 'card checks-add', noValidate: true, onsubmit: (event) => {
    event.preventDefault();
    const result = ctx.store.put('checks', { id: newId(), group: group.value, title: title.value, done: false, createdAt: Date.now() });
    if (result.ok) title.value = ''; else toast(Object.values(result.errors)[0]);
    title.focus();
  } }, group, title, button('추가', { type: 'submit' }));

  function toggle(item) {
    const result = ctx.store.put('checks', { ...item, done: !item.done });
    if (!result.ok) { toast(Object.values(result.errors)[0]); draw(); return; }
    if (result.item.done) toast(`«${item.title}» 끝냈어요.`, { action: '되돌리기', onaction: () => ctx.store.put('checks', { ...item, done: false }) });
  }
  const row = (item) => el('li', {}, el('label', { className: 'checks-label' }, el('input', { type: 'checkbox', checked: item.done, dataset: { key: `check-${item.id}` }, onchange: () => toggle(item) }), el('span', { textContent: item.title })),
    iconButton('edit', `${item.title} 고치기`, { dataset: { key: `edit-${item.id}` }, onclick: () => openCheckForm(ctx, item) }));

  function draw() {
    const active = document.activeElement;
    const focusKey = root.contains(active) ? active.dataset.key : null;
    const boxes = () => [...openList.querySelectorAll('input[type=checkbox]')];
    const index = boxes().indexOf(active);
    const sorted = [...checks].sort((a, b) => a.createdAt - b.createdAt);
    const open = sorted.filter((item) => !item.done);
    const finished = sorted.filter((item) => item.done);
    status.hidden = !checks.length;
    status.textContent = open.length ? `${open.length}개 남았어요` : '모두 챙겼어요';
    openList.replaceChildren(...(checks.length
      ? CHECK_GROUPS.map((name) => [name, open.filter((item) => item.group === name)]).filter(([, items]) => items.length)
        .map(([name, items]) => el('section', { className: 'section' }, el('div', { className: 'section-head' }, el('h2', { textContent: name }), el('span', { className: 'muted num', textContent: `${items.length}개` })), el('ul', { className: 'card checks-list' }, items.map(row))))
      : [emptyState('check', '무엇부터 챙길지 모르겠다면', '이집트 여행에 자주 챙기는 것을 모아 뒀어요. 필요한 것만 골라 담아 보세요.', button('추천에서 고르기', { dataset: { key: 'suggest-empty' }, onclick: () => openSuggestions(ctx) }))]));
    done.hidden = !finished.length;
    doneTitle.textContent = `끝낸 항목 ${finished.length}개`;
    doneList.replaceChildren(...finished.map(row));
    suggest.hidden = !checks.length;
    // 체크해서 줄이 사라지면 바로 다음 줄로 포커스를 옮깁니다.
    if (focusKey) (index >= 0 && !boxes().some((box) => box.dataset.key === focusKey) ? boxes()[Math.min(index, boxes().length - 1)] || title : root.querySelector(`[data-key="${CSS.escape(focusKey)}"]`))?.focus({ preventScroll: true });
  }

  const suggest = el('button', { type: 'button', className: 'text-btn', textContent: '추천 보기', dataset: { key: 'suggest' }, onclick: () => openSuggestions(ctx) });
  root.replaceChildren(el('div', { className: 'page checks-page' },
    el('header', { className: 'page-head' }, iconButton('back', '더보기로 돌아가기', { onclick: () => ctx.nav('more') }), el('h1', { textContent: '준비물' }), suggest),
    status, add, openList, done));
  draw();
  return { update(state) { if (state.checks !== checks) { checks = state.checks; draw(); } } };
}

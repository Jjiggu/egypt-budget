import {
  CATEGORIES, LIMITS, STATUSES, dayLabel, estimateTotal, initialDate, isWebLink, itemsOn, needsBooking,
  nightsWithoutLodging, normalizePlan, spentOn, spentOutside, stageOn, toWon, tripDates,
} from './plan-logic.js';

const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const won = (value) => `₩ ${numberFormat.format(value)}`;
const statusClass = { 예약됨: 'plan-status-done', 미예약: 'plan-status-todo', '확인 필요': 'plan-status-check', '예약 불필요': 'plan-status-none' };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null));
  return node;
}

function outLink(href, label, name) {
  const link = el('a', { className: 'plan-action', href, target: '_blank', rel: 'noopener noreferrer', textContent: label });
  link.setAttribute('aria-label', `${name} ${label} (새 창)`);
  return link;
}

function costText(item, rate) {
  if (item.amount === null) return '금액 미정';
  return item.currency === 'EGP' ? `E£ ${numberFormat.format(item.amount)} · 약 ${won(toWon(item, rate))}` : won(item.amount);
}

function estimateText({ won: total, priced, undecided }) {
  if (priced) return won(total);
  return undecided ? '금액 미정' : '없음';
}

function stageText(item, date) {
  const stage = stageOn(item, date);
  if (!stage) return null;
  return (item.category === '숙소' ? { start: '체크인', middle: '숙박 중', end: '체크아웃' } : { start: '시작', middle: '진행 중', end: '마지막 날' })[stage];
}

// onSave(item)·onDelete(item)·onRecordExpense(item) 은 Promise 여도 됩니다. 실패는 반드시 throw(reject) 로 알려 주세요.
// 지출·환율·일정이 밖에서 바뀌면 돌려받은 update({ items, expenses, rate, today, locked, loadError }) 를 부릅니다.
// locked 면(로그아웃) 등록을 막고 열린 폼을 닫습니다. loadError 는 일정을 못 불러온 이유입니다.
export function mountPlan(root, { items, expenses, rate, today, locked = false, loadError = '', onSave, onDelete, onRecordExpense }) {
  let state;
  let unreadable = 0;
  let selected = null;
  let editing = null;
  let busy = false;

  function setState(next) {
    state = { ...state, ...next };
    if (!next.items) return;
    const checked = next.items.map(normalizePlan);
    state.items = checked.filter(({ errors }) => !Object.keys(errors).length).map(({ item }) => item);
    unreadable = checked.length - state.items.length;
  }

  const view = el('div');
  const notice = el('p', { className: 'plan-message' });
  notice.setAttribute('role', 'status');

  // 등록·수정 폼. 화면을 다시 그려도 입력이 남도록 view 밖에 한 번만 만듭니다.
  const choice = (values) => el('select', {}, ...values.map((value) => el('option', { value, textContent: value })));
  const fields = {
    date: el('input', { type: 'date', required: true, min: '2000-01-01', max: '2100-12-31' }),
    endDate: el('input', { type: 'date', max: '2100-12-31' }),
    category: choice(CATEGORIES),
    time: el('input', { type: 'time' }),
    title: el('input', { type: 'text', required: true, maxLength: LIMITS.title, placeholder: '예: 신전 오전 관람' }),
    place: el('input', { type: 'text', maxLength: LIMITS.place, placeholder: '지도에서 찾을 이름' }),
    status: choice(STATUSES),
    currency: el('select', {}, el('option', { value: 'EGP', textContent: 'EGP (E£)' }), el('option', { value: 'KRW', textContent: 'KRW (₩)' })),
    amount: el('input', { type: 'number', inputMode: 'decimal', min: '0', max: String(LIMITS.amount), step: '0.01', placeholder: '비우면 금액 미정' }),
    link: el('input', { type: 'url', maxLength: LIMITS.link, placeholder: 'https://' }),
    note: el('textarea', { rows: 3, maxLength: LIMITS.note, placeholder: '예: 취소 기한, 만나는 곳' }),
  };
  const field = (key, label, hint = '선택') => el('label', { className: `plan-field plan-field-${key}` }, el('span', {}, label, hint ? el('small', { textContent: hint }) : null), fields[key]);
  const formTitle = el('h3', { id: 'plan-form-title' });
  const formMessage = el('p', { className: 'plan-message' });
  formMessage.setAttribute('role', 'alert');
  const saveButton = el('button', { type: 'submit', className: 'plan-primary' });
  const cancelButton = el('button', { type: 'button', className: 'plan-secondary', textContent: '닫기' });
  const deleteButton = el('button', { type: 'button', className: 'plan-secondary plan-delete', textContent: '삭제' });
  const form = el('form', { className: 'plan-form' },
    formTitle,
    el('div', { className: 'plan-fields' },
      field('date', '날짜', ''), field('endDate', '마지막 날', '숙소는 체크아웃 날'),
      field('category', '종류', ''), field('time', '시각'),
      field('title', '제목', ''), field('place', '장소'),
      field('status', '예약 상태', ''), field('currency', '통화', ''), field('amount', '예상 비용'),
      field('link', '예약 링크'), field('note', '예약 메모')),
    formMessage,
    el('div', { className: 'plan-form-actions' }, deleteButton, cancelButton, saveButton));
  const dialog = el('dialog', { className: 'plan-dialog' }, form);
  dialog.setAttribute('aria-labelledby', formTitle.id);

  const syncForm = () => {
    fields.endDate.min = fields.date.value;
    fields.amount.step = fields.currency.value === 'KRW' ? '1' : '0.01';
  };

  function openForm(item) {
    if (busy || state.locked) return;
    editing = item;
    const values = item || { date: selected || state.today, category: '관광', status: '미예약', currency: 'EGP' };
    for (const [key, input] of Object.entries(fields)) input.value = values[key] ?? '';
    syncForm();
    formTitle.textContent = item ? '일정 수정' : '일정 등록';
    saveButton.textContent = item ? '저장하기' : '등록하기';
    deleteButton.hidden = !item;
    formMessage.textContent = '';
    dialog.showModal();
    form.scrollTop = 0;
  }

  // 저장·삭제가 끝난 뒤에만 폼을 닫습니다. 실패하면 입력을 그대로 두고 이유를 보여 줍니다.
  async function run(task, failure, done) {
    busy = true;
    formMessage.textContent = '';
    for (const button of [saveButton, cancelButton, deleteButton]) button.disabled = true;
    let failed = null;
    try {
      await task();
    } catch (error) {
      failed = `${failure} 입력한 내용은 그대로 있어요.${error?.message ? ` (${error.message})` : ''}`;
    }
    busy = false;
    for (const button of [saveButton, cancelButton, deleteButton]) button.disabled = false;
    if (failed) {
      if (!dialog.open) dialog.showModal();
      formMessage.textContent = failed;
      return;
    }
    dialog.close();
    done();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const input = Object.fromEntries(Object.entries(fields).map(([key, node]) => [key, node.value]));
    const { item, errors } = normalizePlan({
      ...input,
      id: editing?.id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: editing?.createdAt ?? Date.now(),
    });
    const [wrong] = Object.keys(errors);
    if (wrong) {
      formMessage.textContent = errors[wrong];
      fields[wrong]?.focus();
      return;
    }
    run(() => onSave(item), '저장하지 못했어요.', () => {
      state.items = [...state.items.filter(({ id }) => id !== item.id), item];
      if (!itemsOn([item], selected).length) selected = item.date;
      notice.textContent = `«${item.title}» 일정을 저장했어요.`;
      render(true);
    });
  });
  deleteButton.addEventListener('click', () => {
    const item = editing;
    if (busy || !window.confirm('이 일정을 삭제할까요?')) return;
    run(() => onDelete(item), '삭제하지 못했어요.', () => {
      state.items = state.items.filter(({ id }) => id !== item.id);
      notice.textContent = `«${item.title}» 일정을 삭제했어요.`;
      render(true);
    });
  });
  cancelButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
  fields.date.addEventListener('change', syncForm);
  fields.currency.addEventListener('change', syncForm);

  async function recordExpense(item) {
    notice.textContent = '';
    try {
      await onRecordExpense(item);
    } catch (error) {
      notice.textContent = `경비 기록을 열지 못했어요.${error?.message ? ` (${error.message})` : ''}`;
    }
  }

  function selectDay(date, jump) {
    selected = date;
    notice.textContent = '';
    render(true);
    if (jump) root.scrollIntoView({ block: 'start' });
  }

  function renderTabs(dates) {
    const tabs = el('nav', { className: 'plan-tabs' });
    tabs.setAttribute('aria-label', '여행 날짜');
    for (const date of dates) {
      const label = dayLabel(date, dates[0]);
      const tab = el('button', { type: 'button', className: 'plan-tab' }, el('b', { textContent: label.day }), ' ', el('span', { textContent: label.date }));
      if (date === selected) tab.setAttribute('aria-current', 'date');
      tab.addEventListener('click', () => selectDay(date));
      tabs.append(tab);
    }
    return tabs;
  }

  function renderCard(item, index) {
    const stage = stageText(item, selected);
    const starts = item.date === selected;
    const edit = el('button', { type: 'button', className: 'plan-action', textContent: '수정' });
    edit.setAttribute('aria-label', `${item.title} 수정`);
    edit.addEventListener('click', () => openForm(item));
    const record = el('button', { type: 'button', className: 'plan-action plan-record', textContent: '경비로 기록' });
    record.setAttribute('aria-label', `${item.title} 경비로 기록`);
    record.addEventListener('click', () => recordExpense(item));
    const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.place)}`;
    return el('li', { className: 'plan-stop' },
      el('span', { className: 'plan-number', textContent: index + 1 }),
      el('article', { className: 'plan-card' },
        el('div', { className: 'plan-card-head' },
          el('span', { className: 'plan-time', textContent: starts ? item.time || '시각 미정' : stage }),
          el('span', { className: 'plan-category', textContent: starts && stage ? `${item.category} · ${stage}` : item.category }),
          el('span', { className: `plan-status ${statusClass[item.status]}`, textContent: item.status })),
        el('h4', { textContent: item.title }),
        item.place ? el('p', { className: 'plan-place', textContent: item.place }) : null,
        item.endDate ? el('p', { className: 'plan-period', textContent: `${dayLabel(item.date, item.date).date} ~ ${dayLabel(item.endDate, item.date).date}` }) : null,
        el('p', { className: 'plan-cost' }, el('span', { textContent: '예상 ' }), costText(item, state.rate), starts ? null : el('small', { textContent: ' 시작일에 합산' })),
        item.note ? el('p', { className: 'plan-note', textContent: item.note }) : null,
        el('div', { className: 'plan-actions' },
          item.place ? outLink(map, '지도 열기', item.title) : null,
          isWebLink(item.link) ? outLink(item.link, '예약 링크', item.title) : null,
          record, edit)));
  }

  function moneyCell(label, value, detail) {
    return el('div', { className: 'plan-money-cell' }, el('span', { textContent: label }), el('strong', { textContent: value }), el('small', { textContent: detail }));
  }

  const undecidedText = ({ undecided }) => (undecided ? `금액 미정 ${undecided}건 제외` : '환율은 여행 기준 적용');

  function renderDay(dates) {
    const label = dayLabel(selected, dates[0]);
    const dayItems = itemsOn(state.items, selected);
    const spent = spentOn(state.expenses, selected);
    const estimate = estimateTotal(state.items, state.rate, selected);
    return el('div', { className: 'plan-day' },
      el('h3', { textContent: `${label.day} ${label.date}` }),
      el('div', { className: 'plan-money' },
        moneyCell('쓴 돈', won(spent.won), `지출 ${spent.count}건`),
        moneyCell('예상 비용', estimateText(estimate), undecidedText(estimate))),
      dayItems.length
        ? el('ol', { className: 'plan-timeline' }, ...dayItems.map(renderCard))
        : el('p', { className: 'plan-empty', textContent: '이날은 등록한 일정이 없어요.' }));
  }

  function jumpList(title, empty, rows) {
    return el('div', { className: 'plan-check' },
      el('h4', {}, title, el('span', { textContent: rows.length })),
      rows.length ? el('ul', {}, ...rows.map(({ date, name, tag }) => {
        const button = el('button', { type: 'button' }, el('span', { textContent: dayLabel(date, date).date }), el('b', { textContent: name }), el('small', { textContent: tag }));
        button.addEventListener('click', () => selectDay(date, true));
        return el('li', {}, button);
      })) : el('p', { textContent: empty }));
  }

  function renderOverview(dates) {
    const total = estimateTotal(state.items, state.rate);
    const outside = spentOutside(state.expenses, dates);
    return el('div', { className: 'plan-overview' },
      el('h3', { textContent: '전체 요약' }),
      el('div', { className: 'plan-money plan-money-total' }, moneyCell('예상 비용 합계', estimateText(total), undecidedText(total)),
        outside.count ? moneyCell('여행 날짜 밖에서 쓴 돈', won(outside.won), `지출 ${outside.count}건`) : null),
      jumpList('예약 확인할 일정', '모두 예약했어요.', needsBooking(state.items).map((item) => ({ date: item.date, name: item.title, tag: item.status }))),
      jumpList('숙소 없는 밤', '모든 밤에 숙소가 있어요.', nightsWithoutLodging(state.items).map((date) => ({ date, name: '이날 밤 숙소가 없어요', tag: '숙소 없음' }))));
  }

  function render(focusTab = false) {
    const dates = tripDates(state.items);
    if (!dates.includes(selected)) selected = initialDate(dates, state.today);
    const scroll = view.querySelector('.plan-tabs')?.scrollLeft ?? 0;
    const add = el('button', { type: 'button', className: 'plan-primary', textContent: '＋ 일정 등록' });
    add.addEventListener('click', () => openForm(null));
    const tabs = dates.length ? renderTabs(dates) : null;
    view.replaceChildren(
      el('div', { className: 'plan-head' }, el('div', {}, el('h2', { textContent: '여행 일정' }), el('p', { textContent: '일정과 예약, 그날 쓴 돈을 함께 봐요.' })), state.locked ? null : add),
      ...(state.loadError ? [el('p', { className: 'plan-message', textContent: state.loadError })] : []),
      ...(unreadable ? [el('p', { className: 'plan-message', textContent: `읽지 못한 일정이 ${unreadable}건 있어요.` })] : []),
      ...(tabs ? [tabs, renderDay(dates), renderOverview(dates)] : [el('p', { className: 'plan-empty', textContent: state.locked ? '로그인하면 여행 일정을 볼 수 있어요.' : '첫 일정을 등록하면 날짜별로 모아 보여 드려요.' })]));
    if (!tabs) {
      if (focusTab) add.focus({ preventScroll: true });
      return;
    }
    const current = tabs.querySelector('[aria-current]');
    tabs.scrollLeft = scroll;
    if (current.offsetLeft < tabs.scrollLeft || current.offsetLeft + current.offsetWidth > tabs.scrollLeft + tabs.clientWidth) {
      tabs.scrollLeft = current.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2;
    }
    if (focusTab) current.focus({ preventScroll: true });
  }

  setState({ items, expenses, rate, today, locked, loadError });
  root.classList.add('plan-root');
  root.replaceChildren(view, notice, dialog);
  render();
  return { update(next) {
    setState(next);
    if (state.locked) {
      notice.textContent = '';
      if (dialog.open) dialog.close();
    }
    render();
  } };
}

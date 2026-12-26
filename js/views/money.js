import { CURRENCIES, EXPENSE_CATEGORIES, LIMITS, PAY_METHODS, dayLabel, isDate } from '../model.js';
import { button, chips, el, emptyState, field, formatMoney, formatWon, icon, newId, openSheet, select, toast } from '../ui.js';
import { NO_METHOD, byCategory, byMethod, dailyTotals, filterExpenses, groupByDate, parseAmount, percentLabel, summarize, sumWon, toCsv, wonToCurrency } from '../logic/money.js';
import { EXPENSE_ICON, keepFocus, openExpenseForm, removeWithUndo } from './expense-form.js';

function dateText(date, today) {
  const [year, month, day] = date.split('-').map(Number);
  const text = `${month}월 ${day}일 ${dayLabel(date, date).weekday}요일`;
  if (date === today) return `오늘 · ${text}`;
  return year === Number(today.slice(0, 4)) ? text : `${year}년 ${text}`;
}

function openConverter(ctx) {
  const { EGP } = ctx.store.get().trip.rates;
  const restoreFocus = keepFocus();
  const input = (oninput) => el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '0', maxLength: 16, className: 'num', oninput });
  const show = (value) => (Number.isFinite(value) ? value.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : '');
  const pound = input(() => { const value = parseAmount(pound.value); won.value = value === null ? '' : show(Math.round(value * EGP)); });
  const won = input(() => { const value = parseAmount(won.value); pound.value = value === null ? '' : show(wonToCurrency(value, EGP)); });
  const sheet = openSheet({
    title: '환율 계산',
    body: el('div', { className: 'money-convert' },
      el('div', { className: 'fields' }, field('이집트 파운드 E£', pound), field('원 ₩', won)),
      el('p', { className: 'muted num', textContent: `E£1 = ₩${EGP.toLocaleString('ko-KR')} · 설정에 적어 둔 환율이에요` }),
      el('ul', { className: 'money-quick num' }, [20, 50, 100, 200, 500, 1000].map((value) => el('li', {}, el('span', { textContent: formatMoney(value, 'EGP') }), el('strong', { textContent: formatWon(value * EGP) }))))),
    footer: button('환율 바꾸기', { kind: 'ghost', onclick: () => { sheet.close(); ctx.nav('settings'); } }),
    onclose: restoreFocus,
  });
  pound.focus();
}

function downloadCsv(ctx) {
  const { expenses, plans, extras } = ctx.store.get();
  const url = URL.createObjectURL(new Blob([toCsv(expenses, [...plans, ...extras])], { type: 'text/csv;charset=utf-8' }));
  const link = el('a', { href: url, download: `이집트-가계부-${ctx.today()}.csv` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(`지출 ${expenses.length}건을 파일로 만들었어요.`);
}

// 일정 없이 따로 적는 예정 지출(기념품, 팁 등)
function openExtraForm(ctx, item = null) {
  const restoreFocus = keepFocus();
  const amount = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '0', maxLength: 20, value: item?.amount ?? '' });
  const currency = select(CURRENCIES);
  currency.value = item?.currency || 'EGP';
  const category = chips(EXPENSE_CATEGORIES.map((value) => ({ value, label: value, iconName: EXPENSE_ICON[value] })), { value: item?.category || '기념품', label: '분류' });
  const method = chips([{ value: '', label: '미정' }, ...PAY_METHODS], { value: item?.method || '', label: '낼 수단' });
  const title = el('input', { type: 'text', autocomplete: 'off', maxLength: LIMITS.title, value: item && item.title !== item.category ? item.title : '', placeholder: '안 적으면 분류 이름' });
  const error = el('p', { className: 'form-error', attrs: { role: 'alert' } });
  const form = el('form', { id: 'extra-form', className: 'money-form', noValidate: true, onsubmit: (event) => {
    event.preventDefault();
    const value = parseAmount(amount.value);
    const result = ctx.store.put('extras', { id: item?.id || newId(), createdAt: item?.createdAt ?? Date.now(), category: category.value, title: title.value, currency: currency.value, amount: value ?? NaN, method: method.value || null });
    if (result.ok) { sheet.close(); toast(item ? '예정을 고쳤어요.' : '예정에 넣었어요.'); return; }
    error.textContent = value === null ? '금액을 입력해 주세요.' : Object.values(result.errors)[0];
    amount.setAttribute('aria-invalid', String(Boolean(result.errors.amount)));
    if (result.errors.amount) amount.focus();
  } },
    el('div', { className: 'money-form-row' }, el('span', { className: 'field-label', textContent: '분류' }), category),
    el('div', { className: 'fields' }, field('예상 금액', amount), field('통화', currency), field('내용', title, { hint: '선택', wide: true })),
    el('div', { className: 'money-form-row' }, el('span', { className: 'field-label', textContent: '낼 수단' }), method), error);
  const sheet = openSheet({ title: item ? '예정 고치기' : '예정 추가', body: form, onclose: restoreFocus, footer: [
    item && button('삭제', { kind: 'danger', onclick: () => { sheet.close(); removeWithUndo(ctx, 'extras', item, '예정을 지웠어요.'); } }),
    button('저장', { type: 'submit', attrs: { form: form.id } }),
  ].filter(Boolean) });
  if (!item) amount.focus();
}
async function openPlanned(ctx, plan) {
  if (!plan.date) { openExtraForm(ctx, plan); return; }
  try { (await import('./plan-form.js')).openPlanForm(ctx, { item: plan, focus: 'amount' }); } catch { toast('일정을 열지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
}

const stat = (label, value, hint) => el('div', { className: 'money-stat' }, el('dt', { textContent: label }), el('dd', { className: 'num' }, value, hint && el('small', { textContent: hint })));

// 홈의 예산 카드도 같이 씁니다. 예산이나 예정이 없으면 null.
export const plannedLine = ({ planned, afterPlanned }) => (afterPlanned === null || !planned.won ? null : el('p', { className: `money-left num${afterPlanned < 0 ? ' money-minus' : ''}` }, '예정까지 빼면 ',
  el('strong', { textContent: afterPlanned < 0 ? `${formatWon(-afterPlanned)} 모자라요` : formatWon(afterPlanned) })));
export const budgetBar = ({ bar, remaining, planned }) => bar && el('div', { className: `money-budget num${remaining < 0 ? ' money-over' : ''}` },
  el('div', { className: 'money-bar', attrs: { 'aria-hidden': 'true' } }, el('i', { style: `width:${bar.used * 100}%` }), el('i', { className: 'money-bar-planned', style: `width:${bar.planned * 100}%` })),
  planned.won > 0 && el('p', { className: 'money-legend' }, el('span', { textContent: '쓴 돈' }), el('span', { className: 'money-legend-planned', textContent: `예정 ${formatWon(planned.won)}` })));

function summaryCard(ctx, s) {
  const over = s.remaining !== null && s.remaining < 0;
  const main = s.remaining === null ? s.spent : Math.abs(s.remaining);
  const label = s.remaining === null ? '지금까지 쓴 돈' : over ? '예산 초과' : '남은 예산';
  return el('section', { className: `card money-summary${over ? ' money-over' : ''}`, attrs: { 'aria-label': '예산 요약' } },
    el('p', { className: 'money-summary-label', textContent: label }),
    el('p', { className: `money-summary-value num${formatWon(main).length > 11 ? ' money-long' : ''}`, textContent: formatWon(main) }),
    s.remaining === null
      ? el('div', { className: 'money-nobudget' }, el('p', { className: 'muted', textContent: '예산을 정하면 남은 돈을 바로 알려 드려요.' }), button('예산 정하기', { kind: 'ghost', className: 'btn btn-ghost btn-small', dataset: { key: 'budget' }, onclick: () => ctx.nav('settings') }))
      : [plannedLine(s), budgetBar(s),
        el('p', { className: 'money-used num' }, el('strong', { textContent: `${percentLabel(s.usedRatio)} 썼어요` }), ` · 예산 ${formatWon(s.budget)}`)],
    s.during && el('dl', { className: 'money-stats' }, stat('오늘 쓴 돈', formatWon(s.todayWon)),
      s.perDay !== null && stat('앞으로 하루', formatWon(s.perDay), s.planned.won ? `오늘 포함 ${s.daysLeft}일, 예정 비용 빼고` : `오늘 포함 ${s.daysLeft}일`)));
}

function expenseRow(ctx, item, planTitles) {
  const details = [item.note && item.category, item.method, planTitles.get(item.planId) !== item.note && planTitles.get(item.planId)].filter(Boolean).join(' · ');
  return el('li', {}, el('button', { type: 'button', className: 'money-row', dataset: { key: item.id }, onclick: () => openExpenseForm(ctx, { item }) },
    el('span', { className: 'money-row-icon' }, icon(EXPENSE_ICON[item.category], 20)),
    el('span', { className: 'money-row-text' }, el('strong', { textContent: item.note || item.category }), details && el('small', { textContent: details })),
    el('span', { className: 'money-row-won num' }, el('strong', { textContent: formatWon(item.won) }), item.currency !== 'KRW' && el('small', { textContent: formatMoney(item.amount, item.currency) }))));
}

const barRow = (label, won, ratio, extra) => el('li', { className: 'money-share' },
  el('span', { className: 'money-share-name', textContent: label }), el('span', { className: 'money-share-won num' }, extra && el('small', { textContent: extra }), el('strong', { textContent: formatWon(won) })),
  el('span', { className: 'money-bar', attrs: { 'aria-hidden': 'true' } }, el('i', { style: `width:${ratio * 100}%` })));
const block = (title, hint, ...children) => el('section', { className: 'card money-block' }, el('h2', { textContent: title }), hint && el('p', { className: 'muted', textContent: hint }), ...children);

export function mount(root, ctx, params = {}) {
  let day = isDate(params.date) ? params.date : ''; // 일정에서 날짜를 눌러 들어오면 그날 내역만
  let state = ctx.store.get();
  const summary = el('div');
  const panel = el('div', { className: 'money-panel' });
  const list = el('div');
  const tabs = chips([{ value: 'list', label: '내역' }, { value: 'stats', label: '한눈에' }, { value: 'planned', label: '예정' }], { value: 'list', label: '가계부 보기', onchange: draw });
  tabs.classList.add('money-tabs');
  const category = select([{ value: '', label: '모든 분류' }, ...EXPENSE_CATEGORIES], { onchange: drawList, attrs: { 'aria-label': '분류로 거르기' } });
  const method = select([{ value: '', label: '현금·카드 전체' }, ...PAY_METHODS, NO_METHOD], { onchange: drawList, attrs: { 'aria-label': '결제 수단으로 거르기' } });
  const filters = el('div', { className: 'money-filters' }, category, method);
  const exportButton = el('button', { type: 'button', className: 'text-btn money-export', textContent: '전체 내역을 엑셀용 파일(CSV)로 받기', onclick: () => downloadCsv(ctx) });
  const add = button('지출 적기', { iconName: 'plus', dataset: { key: 'add' }, onclick: () => openExpenseForm(ctx, { defaults: { date: day && day <= ctx.today() ? day : ctx.today() } }) });
  const dayText = el('strong');
  const dayBar = el('div', { className: 'money-dayonly' }, dayText, el('button', { type: 'button', className: 'text-btn', textContent: '전체 보기', onclick: () => { day = ''; draw(); category.focus(); } }));

  function drawList() {
    const today = ctx.today();
    const planTitles = new Map([...state.plans, ...state.extras].map(({ id, title }) => [id, title]));
    dayBar.hidden = !day;
    if (day) dayText.textContent = `${dateText(day, today)} 내역`;
    const shown = filterExpenses(state.expenses, { date: day, category: category.value, method: method.value });
    const filtered = day || category.value || method.value;
    list.replaceChildren(...[
      filtered && el('p', { className: 'money-filtered num', attrs: { role: 'status' } }, `${shown.length}건 · `, el('strong', { textContent: formatWon(sumWon(shown)) })),
      !shown.length && (day && !category.value && !method.value ? emptyState('wallet', '이날 적은 지출이 없어요') : emptyState('search', '맞는 지출이 없어요', '다른 분류나 결제 수단을 골라 보세요.')),
      ...groupByDate(shown).map((group) => el('section', { className: 'money-day' },
        el('header', {}, el('h2', { textContent: dateText(group.date, today) }), el('span', { className: 'num', textContent: formatWon(group.won) })),
        el('ul', { className: 'card' }, group.items.map((item) => expenseRow(ctx, item, planTitles))))),
    ].filter(Boolean));
  }

  function listPanel() {
    if (!state.expenses.length) return [emptyState('wallet', '아직 적은 지출이 없어요', '금액만 적으면 원화로 바꿔 모아 드려요.')];
    drawList();
    return [dayBar, filters, list, exportButton];
  }

  function statsPanel(s) {
    if (!state.expenses.length) return [emptyState('wallet', '아직 볼 지출이 없어요', '지출을 적으면 분류별·날짜별로 정리해 드려요.')];
    const today = ctx.today();
    const days = dailyTotals(state.expenses, s, today);
    const most = Math.max(...days.map(({ won }) => won), 1);
    return [
      block('쓴 돈', null, el('p', { className: 'money-total num', textContent: formatWon(s.spent) }),
        s.before !== null && el('ul', {}, barRow('여행 전 결제', s.before, s.before / s.spent), barRow('떠난 날부터 쓴 돈', s.local, s.local / s.spent))),
      block('분류별', null, el('ul', {}, byCategory(state.expenses).map(({ key, won, ratio }) => barRow(key, won, ratio, percentLabel(ratio))))),
      block('현금과 카드', null, el('ul', {}, byMethod(state.expenses).map(({ key, won, ratio }) => barRow(key, won, ratio, percentLabel(ratio))))),
      days.length > 0 && block('날짜별', s.startDate ? '여행 전 결제는 빼고 보여 드려요.' : null, el('ul', {}, days.map(({ date, won }) => barRow(dateText(date, today), won, won / most)))),
    ].filter(Boolean);
  }

  function plannedPanel({ planned, afterPlanned }) {
    const addExtra = button('예정 추가', { kind: 'ghost', iconName: 'plus', dataset: { key: 'add-extra' }, onclick: () => openExtraForm(ctx) });
    const spentExtras = state.extras.filter(({ id }) => !planned.items.some(({ plan }) => plan.id === id)); // 다 써도 고치거나 지울 수 있게 남겨 둡니다.
    if (!planned.items.length && !planned.unknown && !spentExtras.length) return [emptyState('calendar', '예정된 비용이 없어요', '일정에 적은 예상 금액이 여기에 모여요. 기념품이나 팁은 따로 추가하세요.', addExtra)];
    const today = ctx.today();
    return [
      block('앞으로 나갈 돈', '아직 내지 않은 일정 비용과 따로 적은 예정이에요. 쓴 돈에는 넣지 않았어요.', el('p', { className: 'money-total num', textContent: formatWon(planned.won) }),
        afterPlanned !== null && el('p', { className: `money-after num${afterPlanned < 0 ? ' money-minus' : ''}` }, '예산에서 예정까지 빼면 ', el('strong', { textContent: afterPlanned < 0 ? `${formatWon(-afterPlanned)} 초과` : `${formatWon(afterPlanned)} 남아요` })),
        planned.unknown > 0 && el('p', { className: 'muted', textContent: `금액 미정인 일정 ${planned.unknown}개는 빠져 있어요.` })),
      planned.methods.some(({ method }) => method !== NO_METHOD) && block('낼 수단별로 준비할 돈', '현금은 통화별로 챙기세요. «낼 수단»에서 고른 대로 모았어요.',
        el('ul', { className: 'money-prepare' }, planned.methods.map(({ method, won, sums }) => el('li', {},
          el('strong', { textContent: method === NO_METHOD ? '정하지 않음' : method }),
          el('span', { className: 'num', textContent: `${sums.map(({ amount, currency }) => formatMoney(amount, currency)).join(' + ')}${sums.some(({ currency }) => currency !== 'KRW') ? ` · 약 ${formatWon(won)}` : ''}` }))))),
      el('div', { className: 'money-planned-head' }, el('p', { className: 'muted', textContent: '누르면 고칠 수 있어요. 일정은 비용을 비우면 빠져요.' }), addExtra),
      (planned.items.length > 0 || spentExtras.length > 0) && el('ul', { className: 'card money-planned' }, planned.items.map(({ plan, won, estimateWon, paidWon, paidAmount, amount, currency }) => el('li', {},
        el('button', { type: 'button', className: 'money-row-text', dataset: { key: `edit-${plan.id}` }, onclick: () => openPlanned(ctx, plan) }, el('strong', { textContent: plan.title }), el('small', { className: 'num', textContent: `${plan.date ? dateText(plan.date, today) : plan.category}${plan.method ? ` · ${plan.method}` : ''}${plan.date < today ? ' · 지난 일정' : ''}` }),
          paidWon > 0 && el('small', { className: 'num', textContent: paidAmount === null ? `예상 ${formatWon(estimateWon)} · 낸 돈 ${formatWon(paidWon)}` : `예상 ${formatMoney(plan.amount, currency)} · 낸 돈 ${formatMoney(paidAmount, currency)}` }),
          el('small', { className: `num${paidWon > 0 ? ' money-balance' : ''}`, textContent: `${paidWon > 0 ? '잔금 ' : ''}${currency === 'KRW' ? formatWon(won) : `${formatMoney(amount, currency)} · 약 ${formatWon(won)}`}` })),
        button('지출로 적기', { kind: 'ghost', className: 'btn btn-ghost btn-small', dataset: { key: `plan-${plan.id}` }, attrs: { 'aria-label': `${plan.title} 지출로 적기` }, onclick: () => openExpenseForm(ctx, { defaults: { planId: plan.id } }) }))),
        spentExtras.map((extra) => el('li', {}, el('button', { type: 'button', className: 'money-row-text', dataset: { key: `edit-${extra.id}` }, onclick: () => openPlanned(ctx, extra) },
          el('strong', { textContent: extra.title }), el('small', { className: 'num', textContent: `예상 ${formatMoney(extra.amount, extra.currency)} · 다 썼어요` }))))),
    ].filter(Boolean);
  }

  function draw() {
    const focusKey = root.contains(document.activeElement) && document.activeElement.dataset.key;
    const s = summarize(state, ctx.today());
    summary.replaceChildren(summaryCard(ctx, s));
    panel.replaceChildren(...{ list: listPanel, stats: statsPanel, planned: plannedPanel }[tabs.value](s));
    if (focusKey) root.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  }

  root.replaceChildren(el('div', { className: 'page money-page' },
    el('header', { className: 'page-head' }, el('h1', { textContent: '가계부' }), el('button', { type: 'button', className: 'text-btn', textContent: '환율 계산', dataset: { key: 'convert' }, onclick: () => openConverter(ctx) })),
    summary, tabs, panel, el('div', { className: 'money-add' }, add)));
  draw();

  let drawnOn = ctx.today();
  return {
    update(next) {
      const changed = ['trip', 'plans', 'expenses', 'extras'].some((key) => next[key] !== state[key]) || drawnOn !== ctx.today();
      state = next;
      drawnOn = ctx.today();
      if (changed) draw();
    },
  };
}

import { CURRENCIES, EXPENSE_CATEGORIES, PAY_METHODS, dayLabel } from '../model.js';
import { button, chips, confirmSheet, el, field, formatMoney, formatWon, newId, openSheet, select, toast } from '../ui.js';
import { parseAmount, planDefaults, priceExpense } from '../logic/money.js';

export const EXPENSE_ICON = { 식비: 'food', 교통: 'car', 숙소: 'bed', 입장료: 'ticket', 쇼핑: 'wallet', 기념품: 'gift', 팁: 'coin', 기타: 'dot' };
const SYMBOL = { EGP: 'E£', KRW: '₩', USD: '$' };
const CURRENCY_LABEL = { EGP: 'E£ 파운드', KRW: '₩ 원', USD: '$ 달러' };
const LAST_KEY = 'trip-expense-last';

// 마지막에 쓴 통화·결제 수단은 이 휴대폰에만 기억합니다. 저장 공간을 못 써도 입력은 되어야 합니다.
function readLast() {
  let last = {};
  try { last = JSON.parse(localStorage.getItem(LAST_KEY)) || {}; } catch { /* 기본값 사용 */ }
  return { currency: CURRENCIES.includes(last.currency) ? last.currency : 'EGP', method: PAY_METHODS.includes(last.method) ? last.method : '현금' };
}
function writeLast({ currency, method }) {
  try { localStorage.setItem(LAST_KEY, JSON.stringify({ currency, method })); } catch { /* 기억만 못 할 뿐 */ }
}

export function removeWithUndo(ctx, collection, item, message) {
  ctx.store.remove(collection, item.id);
  toast(message, { action: '되돌리기', onaction: () => { if (!ctx.store.put(collection, item).ok) toast('되돌리지 못했어요.'); } });
}

// 화면이 다시 그려져도 시트를 닫으면 눌렀던 줄로 포커스를 돌려놓습니다.
export function keepFocus() {
  const key = document.activeElement?.dataset.key;
  return () => { if (key && document.activeElement === document.body) document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus(); };
}

// draft 는 확인 없이 닫힌 내용을 다시 열 때만 씁니다.
export function openExpenseForm(ctx, { item = null, defaults = {}, draft = null } = {}) {
  const { trip, plans, expenses, extras } = ctx.store.get();
  const last = readLast();
  const linked = [...plans, ...extras].find(({ id }) => id === defaults.planId);
  const given = Object.fromEntries(Object.entries(defaults).filter(([, value]) => value !== null && value !== undefined && value !== ''));
  const start = draft || item || { ...last, category: '식비', date: ctx.today(), note: '', planId: null, amount: null, ...(linked && planDefaults(linked, expenses, trip.rates, ctx.today())), ...given };
  const restoreFocus = keepFocus();
  let rateTouched = Boolean(draft?.rateTouched), finished = false, asking = false;

  const symbol = el('span', { className: 'money-form-symbol', attrs: { 'aria-hidden': 'true' } });
  const amount = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '0', maxLength: 20, value: start.amount ?? '', oninput: refresh, attrs: { 'aria-label': '금액', enterkeyhint: 'done' } });
  const converted = el('p', { className: 'money-form-won num', attrs: { 'aria-live': 'polite' } });
  const currency = chips(CURRENCIES.map((value) => ({ value, label: CURRENCY_LABEL[value] })), { value: start.currency, label: '통화', onchange: () => { rateTouched = false; refresh(); } });
  const rate = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', maxLength: 12, value: draft?.rate ?? '', oninput: () => { rateTouched = true; refresh(); } });
  const rateHint = el('small');
  const rateField = el('label', { className: 'money-form-rate' }, el('span', {}, '적용 환율', rateHint), rate);
  const rateSwitch = el('button', { type: 'button', className: 'text-btn money-form-now', onclick: () => {
    rateTouched = parseAmount(rate.value) !== trip.rates[currency.value];
    if (rateTouched) rate.value = trip.rates[currency.value];
    refresh();
  } });
  const category = chips(EXPENSE_CATEGORIES.map((value) => ({ value, label: value, iconName: EXPENSE_ICON[value] })), { value: start.category, label: '분류' });
  const method = chips(PAY_METHODS, { value: start.method, label: '결제 수단' });
  const date = el('input', { type: 'date', value: start.date, required: true });
  const note = el('input', { type: 'text', value: start.note, maxLength: 80, autocomplete: 'off', placeholder: '예: 점심, 택시' });
  const sorted = [...plans].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  const options = [{ value: '', label: '연결 안 함' }, ...sorted.map((plan) => ({ value: plan.id, label: `${dayLabel(plan.date, plan.date).short} ${plan.title}` })), ...extras.map(({ id, title }) => ({ value: id, label: `예정 · ${title}` }))];
  if (start.planId && !options.some(({ value }) => value === start.planId)) options.push({ value: start.planId, label: '지워진 일정·예정' });
  const planId = select(options);
  planId.value = start.planId || '';
  const error = el('p', { className: 'form-error', attrs: { role: 'alert' } });
  const controls = { amount, rate, date, note };

  const price = () => priceExpense({ amount: parseAmount(amount.value), currency: currency.value, typedRate: rateTouched ? parseAmount(rate.value) ?? NaN : null, previous: item, rates: trip.rates });
  function refresh() {
    const code = currency.value;
    const value = parseAmount(amount.value);
    const priced = price();
    symbol.textContent = SYMBOL[code];
    rateField.hidden = code === 'KRW';
    if (!rateTouched) rate.value = priced.rate ?? '';
    // 고치는 지출은 기록 당시 환율이 기본이고, 설정 환율이 다르면 바꿔 쓸 수 있습니다.
    const now = trip.rates[code];
    rateSwitch.hidden = !(item && code === item.currency && code !== 'KRW' && item.rate !== now);
    rateSwitch.textContent = parseAmount(rate.value) === now ? `적을 때 환율로 (₩${item?.rate})` : `지금 환율로 (₩${now})`;
    rateHint.textContent = `${SYMBOL[code]}1 = ₩`;
    if (value === null) converted.textContent = code === 'KRW' ? '원화로 적어요' : '원화로 바로 바꿔 보여 드려요';
    else if (Number.isNaN(value)) converted.textContent = '숫자만 입력해 주세요';
    else if (code === 'KRW') converted.textContent = formatWon(value);
    else converted.textContent = Number.isFinite(priced.won) ? `${formatMoney(value, code)} = ${formatWon(priced.won)}` : '환율을 확인해 주세요';
  }

  function save(again) {
    const result = ctx.store.put('expenses', {
      ...(item || { id: newId(), createdAt: Date.now() }),
      date: date.value, category: category.value, note: note.value, currency: currency.value, method: method.value || null, planId: planId.value || null,
      amount: parseAmount(amount.value) ?? NaN, ...price(),
    });
    const errors = result.ok ? {} : result.errors;
    if (amount.value.trim() === '') errors.amount &&= '금액을 입력해 주세요.';
    else if (Number.isNaN(parseAmount(amount.value))) errors.amount &&= '금액은 숫자만 입력해 주세요.';
    for (const [key, control] of Object.entries(controls)) control.setAttribute('aria-invalid', String(Boolean(errors[key])));
    error.textContent = Object.values(errors)[0] || '';
    if (!result.ok) { controls[Object.keys(controls).find((key) => errors[key])]?.focus(); return; }
    if (!item) writeLast(result.item);
    if (!again) { finished = true; sheet.close(); toast(item ? '고쳤어요.' : `${formatWon(result.item.won)} 적었어요.`); return; }
    amount.value = ''; note.value = ''; planId.value = ''; rateTouched = false;
    refresh();
    baseline = JSON.stringify(read());
    draft = null;
    sheet.node.querySelector('.sheet-body').scrollTop = 0;
    amount.focus();
    toast(`${formatWon(result.item.won)} 적었어요. 이어서 적어 주세요.`);
  }

  const form = el('form', { id: `expense-${newId()}`, className: 'money-form', noValidate: true, onsubmit: (event) => { event.preventDefault(); save(false); } },
    el('label', { className: 'money-form-amount' }, symbol, amount), converted, currency,
    el('div', { className: 'money-form-row' }, el('span', { className: 'field-label', textContent: '분류' }), category),
    el('div', { className: 'money-form-row' }, el('span', { className: 'field-label', textContent: '결제 수단' }), method),
    rateField, rateSwitch,
    el('div', { className: 'fields' }, field('날짜', date), field('메모', note), field('연결할 일정·예정', planId, { hint: '선택', wide: true })),
    error);
  const submit = button('저장', { type: 'submit', attrs: { form: form.id } });
  const side = item
    ? button('삭제', { kind: 'danger', onclick: () => { finished = true; sheet.close(); removeWithUndo(ctx, 'expenses', item, '지출을 지웠어요.'); } })
    : button('저장하고 하나 더', { kind: 'ghost', className: 'btn btn-ghost money-more', onclick: () => save(true) });
  const read = () => ({ amount: amount.value, currency: currency.value, rate: rateTouched ? rate.value : '', rateTouched, category: category.value, method: method.value, date: date.value, note: note.value, planId: planId.value });
  const sheet = openSheet({ title: item ? '지출 고치기' : '지출 적기', body: form, footer: [side, submit], onclose: () => {
    restoreFocus();
    // 브라우저가 확인 없이 닫는 경우(뒤로 가기 두 번 등)에도 쓰던 내용을 되살릴 수 있게 합니다.
    if (dirty()) toast('저장하지 않고 닫았어요.', { action: '다시 열기', onaction: () => openExpenseForm(ctx, { item, draft: read() }) });
  } });
  refresh();
  let baseline = JSON.stringify(read());
  const dirty = () => !finished && (draft !== null || JSON.stringify(read()) !== baseline);
  async function leave() {
    if (asking) return;
    asking = true;
    const answer = !dirty() || await confirmSheet({ title: '쓰던 내용을 버릴까요?', message: '아직 저장하지 않았어요.', confirmLabel: '버리기' });
    asking = false;
    if (answer) { finished = true; sheet.close(); }
  }
  sheet.node.querySelector('.sheet-head .icon-btn').onclick = leave;
  sheet.node.addEventListener('cancel', (event) => { if (event.target === sheet.node && dirty()) { event.preventDefault(); leave(); } });
  if (!amount.value) amount.focus();
  return sheet;
}

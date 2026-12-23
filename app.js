const STORAGE_KEY = 'egypt-trip-wallet-v1';
const categories = ['식비', '교통', '숙소', '입장료', '쇼핑', '기타'];
const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const wonFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const today = () => new Date().toLocaleDateString('sv-SE');
const initialState = { budget: 0, rate: 24.8, expenses: [] };

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== 'object') return { ...initialState };
    const expenses = Array.isArray(saved.expenses) ? saved.expenses.filter((item) =>
      item && typeof item.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
      categories.includes(item.category) && ['EGP', 'KRW'].includes(item.currency) &&
      typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0 && item.amount <= 1e12 &&
      (item.currency === 'KRW' || (Number.isFinite(item.rate) && item.rate > 0 && item.rate <= 1e6)) &&
      typeof item.won === 'number' && Number.isSafeInteger(item.won) && item.won > 0
    ).map((item) => ({
      id: item.id, date: item.date, category: item.category,
      note: typeof item.note === 'string' ? item.note.slice(0, 80) : '',
      currency: item.currency, amount: item.amount,
      rate: item.currency === 'EGP' && Number.isFinite(item.rate) && item.rate > 0 ? item.rate : null,
      won: item.won, createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
    })) : [];
    return {
      budget: Number.isSafeInteger(saved.budget) && saved.budget >= 0 ? saved.budget : 0,
      rate: Number.isFinite(saved.rate) && saved.rate > 0 && saved.rate <= 1e6 ? saved.rate : initialState.rate,
      expenses,
    };
  } catch {
    return { ...initialState };
  }
}

let state = loadState();
const $ = (selector) => document.querySelector(selector);
const budgetInput = $('#budget');
const rateInput = $('#rate');
const form = $('#expense-form');
const amountInput = $('#amount');
const currencyInput = $('#currency');
const list = $('#expense-list');

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $('#save-state').textContent = '이 기기에 저장됩니다';
    return true;
  } catch {
    $('#save-state').textContent = '저장 공간을 확인하세요';
    return false;
  }
}

function won(value) { return `₩ ${wonFormat.format(value)}`; }
function rawAmount(expense) { return `${expense.currency === 'EGP' ? 'E£' : '₩'} ${numberFormat.format(expense.amount)}`; }

function renderSummary() {
  const spent = state.expenses.reduce((sum, expense) => sum + expense.won, 0);
  const spentEgp = state.expenses.filter((expense) => expense.currency === 'EGP').reduce((sum, expense) => sum + expense.amount, 0);
  const remaining = state.budget - spent;
  $('#budget-total').textContent = won(state.budget);
  $('#spent-total').textContent = won(spent);
  $('#spent-egp').textContent = `E£ ${numberFormat.format(spentEgp)} 결제`;
  $('#remaining').textContent = state.budget > 0 ? (remaining < 0 ? `초과 ${won(Math.abs(remaining))}` : won(remaining)) : '예산을 입력하세요';
  const percent = state.budget > 0 ? Math.round(spent / state.budget * 100) : 0;
  $('#progress').style.width = `${Math.min(100, Math.max(0, percent))}%`;
  $('#progress-label').textContent = state.budget > 0 ? `${percent}% 사용 · ${remaining < 0 ? won(Math.abs(remaining)) + ' 초과' : won(remaining) + ' 남음'}` : '예산을 설정하면 사용 비율을 볼 수 있어요.';
  budgetInput.value = state.budget || '';
  rateInput.value = state.rate;
}

function renderExpenses() {
  list.replaceChildren();
  $('#entry-count').textContent = state.expenses.length ? `${state.expenses.length}건 기록` : '기록이 아직 없어요.';
  if (!state.expenses.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = '첫 지출을 기록하면 여기에 쌓입니다.';
    list.append(empty);
    return;
  }
  [...state.expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).forEach((expense) => {
    const row = document.createElement('li');
    row.className = 'expense-row';
    const info = document.createElement('div');
    info.className = 'expense-info';
    const name = document.createElement('div');
    name.className = 'expense-name';
    const dot = document.createElement('span');
    dot.className = 'category-dot';
    dot.setAttribute('aria-hidden', 'true');
    name.append(dot, document.createTextNode(expense.note || expense.category));
    const meta = document.createElement('p');
    meta.className = 'expense-meta';
    meta.textContent = `${expense.date} · ${expense.category}${expense.note ? ` · ${rawAmount(expense)}` : ''}`;
    info.append(name, meta);
    const values = document.createElement('div');
    values.className = 'expense-values';
    const total = document.createElement('strong');
    total.textContent = won(expense.won);
    const detail = document.createElement('small');
    detail.textContent = expense.currency === 'EGP' ? `${rawAmount(expense)} · ₩${numberFormat.format(expense.rate)}/E£` : '원화 결제';
    values.append(total, detail);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `${expense.date} ${expense.category} 지출 삭제`);
    remove.addEventListener('click', () => {
      if (!window.confirm('이 지출 기록을 삭제할까요?')) return;
      const previous = state.expenses;
      state.expenses = previous.filter((item) => item.id !== expense.id);
      if (!save()) state.expenses = previous;
      render();
    });
    row.append(info, values, remove);
    list.append(row);
  });
}

function render() {
  renderSummary();
  renderExpenses();
}

budgetInput.addEventListener('change', () => {
  const value = Number(budgetInput.value);
  if (!Number.isSafeInteger(value) || value < 0) {
    budgetInput.value = state.budget || '';
    return;
  }
  const previous = state.budget;
  state.budget = value;
  if (!save()) state.budget = previous;
  render();
});

rateInput.addEventListener('change', () => {
  const value = Number(rateInput.value);
  if (!Number.isFinite(value) || value <= 0 || value > 1e6) {
    rateInput.value = state.rate;
    return;
  }
  const previous = state.rate;
  state.rate = value;
  if (!save()) state.rate = previous;
  render();
});

currencyInput.addEventListener('change', () => {
  $('#currency-mark').textContent = currencyInput.value === 'EGP' ? 'E£' : '₩';
  amountInput.step = currencyInput.value === 'EGP' ? '0.01' : '1';
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const amount = Number(amountInput.value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) {
    $('#form-message').textContent = '0보다 큰 금액을 입력해 주세요.';
    return;
  }
  const currency = currencyInput.value;
  const rate = currency === 'EGP' ? state.rate : null;
  const converted = Math.round(currency === 'EGP' ? amount * rate : amount);
  if (!Number.isSafeInteger(converted) || converted <= 0) {
    $('#form-message').textContent = '금액이나 환율을 확인해 주세요.';
    return;
  }
  const expense = {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    date: $('#date').value, category: $('#category').value,
    note: $('#memo').value.trim().slice(0, 80), currency, amount, rate,
    won: converted, createdAt: Date.now(),
  };
  if (!expense.date) {
    $('#form-message').textContent = '날짜를 선택해 주세요.';
    return;
  }
  state.expenses.push(expense);
  if (!save()) {
    state.expenses.pop();
    $('#form-message').textContent = '기기 저장에 실패했어요. 저장 공간을 확인해 주세요.';
    return;
  }
  form.reset();
  $('#date').value = today();
  $('#currency-mark').textContent = 'E£';
  amountInput.step = '0.01';
  $('#form-message').textContent = '';
  amountInput.focus();
  render();
});

$('#export').addEventListener('click', () => {
  const rows = [['날짜', '분류', '내용', '결제 통화', '결제 금액', '적용 환율(원/EGP)', '원화 환산']];
  state.expenses.forEach((expense) => rows.push([
    expense.date, expense.category, expense.note, expense.currency,
    expense.amount, expense.rate ?? '', expense.won,
  ]));
  const csv = '\ufeff' + rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `egypt-expenses-${today()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

$('#date').value = today();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

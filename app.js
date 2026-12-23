import { mountPlan } from './plan.js';

const STORAGE_KEY = 'egypt-trip-wallet-v1';
const USER_KEY = `${STORAGE_KEY}:user:`;
const LAST_USER_KEY = `${STORAGE_KEY}:last-user`;
const LAST_EMAIL_KEY = `${STORAGE_KEY}:last-email`;
const SUPABASE_SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const categories = ['식비', '교통', '숙소', '입장료', '쇼핑', '기타'];
const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const wonFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const today = () => new Date().toLocaleDateString('sv-SE');
const initialState = () => ({ budget: 0, rate: 24.8, expenses: [], plans: [], deletedIds: [], settingsPending: false });
const $ = (selector) => document.querySelector(selector);
const budgetInput = $('#budget');
const rateInput = $('#rate');
const form = $('#expense-form');
const amountInput = $('#amount');
const currencyInput = $('#currency');
const list = $('#expense-list');

function readState(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (!saved || typeof saved !== 'object') return null;
    const budget = Number.isSafeInteger(saved.budget) && saved.budget >= 0 ? saved.budget : 0;
    const rate = Number.isFinite(saved.rate) && saved.rate > 0 && saved.rate <= 1e6 ? saved.rate : 24.8;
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
      rate: item.currency === 'EGP' ? item.rate : null,
      won: item.won, createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
      synced: item.synced === true,
    })) : [];
    return {
      budget, rate, expenses,
      plans: Array.isArray(saved.plans) ? saved.plans.filter((item) => item && typeof item === 'object') : [],
      deletedIds: Array.isArray(saved.deletedIds) ? saved.deletedIds.filter((id) => typeof id === 'string') : [],
      settingsPending: saved.settingsPending === true || (!Object.hasOwn(saved, 'settingsPending') && (budget > 0 || rate !== 24.8)),
    };
  } catch {
    return null;
  }
}

let state = initialState();
let currentUser = null;
let activeStorageKey = null;
let client = null;
let syncBusy = false;
let syncAgain = false;
let sdkLoading = false;
let loadingUserId = null;
let planError = '';
let planChanges = 0;

function setStatus(message, accountMessage = message) {
  $('#save-state').textContent = message;
  $('#auth-message').textContent = accountMessage;
}

function save() {
  if (!activeStorageKey) return true;
  try {
    localStorage.setItem(activeStorageKey, JSON.stringify(state));
    return true;
  } catch {
    setStatus('저장 공간 확인 필요', '기기 저장에 실패했어요. 브라우저 저장 공간을 확인해 주세요.');
    return false;
  }
}

function updateAuthUI() {
  const signedIn = !!currentUser;
  $('#auth-state').textContent = signedIn ? '계정 연결됨' : client ? '로그인하면 DB에 저장됩니다' : 'DB 연결 중';
  $('#login-form').hidden = signedIn || !client;
  $('#account-session').hidden = !signedIn;
  $('#account-email').textContent = currentUser?.email || '';
  $('#sign-out').hidden = !client;
  budgetInput.disabled = !signedIn;
  rateInput.disabled = !signedIn;
  form.querySelectorAll('input, select, button').forEach((element) => { element.disabled = !signedIn; });
  $('#export').disabled = !signedIn || !state.expenses.length;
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
  $('#export').disabled = !currentUser || !state.expenses.length;
  if (!state.expenses.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = currentUser ? '첫 지출을 기록하면 여기에 쌓입니다.' : '로그인하면 여행 장부를 볼 수 있어요.';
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
    remove.addEventListener('click', () => removeExpense(expense));
    row.append(info, values, remove);
    list.append(row);
  });
}

function render() {
  renderSummary();
  renderExpenses();
  updateAuthUI();
  planView.update({ items: state.plans, expenses: state.expenses, rate: state.rate, today: today(), locked: !currentUser, loadError: planError });
}

function mapPlan(row) {
  return {
    id: row.id, date: row.starts_on, endDate: row.ends_on, time: row.start_time,
    category: row.category, title: row.title, place: row.place, status: row.booking_status,
    currency: row.currency, amount: row.amount == null ? null : Number(row.amount),
    note: row.note, link: row.link, createdAt: Date.parse(row.created_at) || 0,
  };
}

function databasePlan(item, userId) {
  return {
    id: item.id, user_id: userId, starts_on: item.date, ends_on: item.endDate, start_time: item.time,
    category: item.category, title: item.title, place: item.place, booking_status: item.status,
    currency: item.currency, amount: item.amount, note: item.note, link: item.link,
    created_at: new Date(item.createdAt).toISOString(),
  };
}

// ponytail: 일정 쓰기는 온라인에서만 합니다. 오프라인 등록이 필요해지면 지출처럼 대기열(synced)을 붙입니다.
async function writePlan(query, nextPlans) {
  if (!client || !currentUser || !navigator.onLine) throw new Error('일정은 인터넷에 연결된 상태에서 저장할 수 있어요.');
  const userId = currentUser.id;
  const { error } = await query(client.from('trip_wallet_plans'), userId);
  if (error) throw new Error('DB 연결을 확인하고 다시 시도해 주세요.');
  if (currentUser?.id !== userId) return;
  planChanges += 1;
  state.plans = nextPlans(state.plans);
  save();
}

const expenseCategory = { 항공: '교통', 이동: '교통', 숙소: '숙소', 관광: '입장료', 투어: '입장료', 식사: '식비' };

function fillExpenseForm(item) {
  $('#date').value = item.date;
  $('#category').value = expenseCategory[item.category] || '기타';
  $('#memo').value = item.title;
  currencyInput.value = item.currency;
  currencyInput.dispatchEvent(new Event('change'));
  amountInput.value = item.amount || '';
  form.scrollIntoView({ block: 'center' });
  amountInput.focus({ preventScroll: true });
}

const planView = mountPlan($('#plan'), {
  items: [], expenses: [], rate: state.rate, today: today(), locked: true,
  onSave: (item) => writePlan((table, userId) => table.upsert(databasePlan(item, userId), { onConflict: 'id' }),
    (plans) => [...plans.filter(({ id }) => id !== item.id), item]),
  onDelete: (item) => writePlan((table, userId) => table.delete().eq('id', item.id).eq('user_id', userId),
    (plans) => plans.filter(({ id }) => id !== item.id)),
  onRecordExpense: fillExpenseForm,
});

function mapExpense(row) {
  return {
    id: String(row.id), date: row.spent_on, category: row.category,
    note: row.note || '', currency: row.currency, amount: Number(row.amount),
    rate: row.exchange_rate == null ? null : Number(row.exchange_rate),
    won: Number(row.won), createdAt: Date.parse(row.created_at) || 0, synced: true,
  };
}

function databaseExpense(expense, userId) {
  return {
    id: expense.id, user_id: userId, spent_on: expense.date,
    category: expense.category, note: expense.note, currency: expense.currency,
    amount: expense.amount, exchange_rate: expense.rate, won: expense.won,
    created_at: new Date(expense.createdAt).toISOString(),
  };
}

async function syncFromDatabase() {
  if (!client || !currentUser || !navigator.onLine) {
    setStatus('기기 저장 · DB 동기화 대기', '오프라인 기록은 기기에 보관하고 연결되면 DB로 동기화합니다.');
    return;
  }
  setStatus('DB 동기화 중', '계정의 예산과 지출을 불러오고 있어요.');
  const userId = currentUser.id;
  const changesBefore = planChanges;
  const [settingsResult, expensesResult, plansResult] = await Promise.all([
    client.from('trip_wallet_settings').select('budget_krw, egp_to_krw').eq('user_id', userId).maybeSingle(),
    client.from('trip_wallet_expenses').select('id, spent_on, category, note, currency, amount, exchange_rate, won, created_at').eq('user_id', userId).order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
    client.from('trip_wallet_plans').select('id, starts_on, ends_on, start_time, category, title, place, booking_status, currency, amount, note, link, created_at').eq('user_id', userId),
  ]);
  if (currentUser?.id !== userId) return;
  // 일정을 못 불러와도 예산·지출 동기화는 계속합니다. 불러오는 동안 저장한 일정은 옛 목록으로 덮지 않습니다.
  planError = plansResult.error ? '일정을 새로 불러오지 못했어요. 기기에 남은 일정을 보여 드려요.' : '';
  if (!plansResult.error && changesBefore === planChanges) state.plans = plansResult.data.map(mapPlan);
  if (settingsResult.error || expensesResult.error) {
    save();
    render();
    setStatus('기기 저장 · DB 동기화 대기', 'DB를 불러오지 못했어요. 연결 상태를 확인한 뒤 다시 열어 주세요.');
    return;
  }
  const remoteExpenses = expensesResult.data.map(mapExpense);
  const remoteIds = new Set(remoteExpenses.map((expense) => expense.id));
  const pendingExpenses = state.expenses.filter((expense) => !expense.synced && !remoteIds.has(expense.id));
  const deleted = new Set(state.deletedIds);
  state.expenses = [...remoteExpenses.filter((expense) => !deleted.has(expense.id)), ...pendingExpenses];
  if (settingsResult.data && !state.settingsPending) {
    state.budget = Number(settingsResult.data.budget_krw);
    state.rate = Number(settingsResult.data.egp_to_krw);
  } else if (!settingsResult.data) {
    state.settingsPending = true;
  }
  save();
  render();
  if (currentUser?.id === userId) await syncPending();
}

async function syncPending() {
  if (!client || !currentUser || !navigator.onLine) {
    setStatus('기기 저장 · DB 동기화 대기', '오프라인 기록은 기기에 보관하고 연결되면 DB로 동기화합니다.');
    return;
  }
  if (syncBusy) { syncAgain = true; return; }
  syncBusy = true;
  const userId = currentUser.id;
  try {
    if (state.settingsPending) {
      const { error } = await client.from('trip_wallet_settings').upsert({
        user_id: userId, budget_krw: state.budget, egp_to_krw: state.rate,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (currentUser?.id !== userId) return;
      if (error) throw error;
      state.settingsPending = false;
      save();
    }
    for (const id of [...state.deletedIds]) {
      const { error } = await client.from('trip_wallet_expenses').delete().eq('id', id).eq('user_id', userId);
      if (currentUser?.id !== userId) return;
      if (error) throw error;
      state.deletedIds = state.deletedIds.filter((item) => item !== id);
      save();
    }
    for (const expense of state.expenses.filter((item) => !item.synced)) {
      const { error } = await client.from('trip_wallet_expenses').upsert(databaseExpense(expense, userId), { onConflict: 'id' });
      if (currentUser?.id !== userId) return;
      if (error) throw error;
      expense.synced = true;
      save();
    }
    if (state.expenses.every((expense) => expense.synced) && !state.settingsPending && !state.deletedIds.length) {
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.setItem(`${STORAGE_KEY}:legacy-migrated`, '1');
      } catch {}
    }
    setStatus('DB 저장 완료', '예산과 지출이 계정에 동기화됐어요.');
    render();
  } catch {
    setStatus('기기 저장 · DB 동기화 대기', '기기에는 저장됐어요. DB 연결이 복구되면 다시 동기화합니다.');
  } finally {
    syncBusy = false;
    if (syncAgain) { syncAgain = false; void syncPending(); }
  }
}

async function activateUser(authUser) {
  if (!authUser) {
    currentUser = null;
    loadingUserId = null;
    planError = '';
    activeStorageKey = null;
    state = initialState();
    setStatus('로그인 필요', client ? '로그인하면 예산과 지출이 계정에 저장됩니다.' : '인터넷 연결을 확인하고 페이지를 새로 열어 주세요.');
    render();
    return;
  }
  if (currentUser?.id === authUser.id) {
    if (loadingUserId === authUser.id) return;
    await syncFromDatabase();
    return;
  }
  currentUser = { id: authUser.id, email: authUser.email || '' };
  activeStorageKey = `${USER_KEY}${authUser.id}`;
  const cached = readState(activeStorageKey);
  const legacy = readState(STORAGE_KEY);
  state = cached || legacy || initialState();
  if (!cached && legacy) state.expenses = state.expenses.map((expense) => ({ ...expense, synced: false }));
  try {
    localStorage.setItem(LAST_USER_KEY, authUser.id);
    localStorage.setItem(LAST_EMAIL_KEY, authUser.email || '');
  } catch {}
  updateAuthUI();
  render();
  loadingUserId = authUser.id;
  try { await syncFromDatabase(); }
  finally { if (loadingUserId === authUser.id) loadingUserId = null; }
}

function initializeClient() {
  const config = window.EGYPT_SUPABASE_CONFIG;
  if (!config?.url || !config?.publishableKey) {
    setStatus('DB 설정 필요', 'Supabase URL과 publishable key를 확인해 주세요.');
    return;
  }
  if (!window.supabase?.createClient) {
    if (!navigator.onLine || sdkLoading) { showOfflineCache(); return; }
    sdkLoading = true;
    const script = document.createElement('script');
    script.src = SUPABASE_SDK_URL;
    script.onload = () => { sdkLoading = false; initializeClient(); };
    script.onerror = () => { sdkLoading = false; showOfflineCache(); };
    document.head.append(script);
    return;
  }
  client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
  });
  updateAuthUI();
  client.auth.onAuthStateChange((_event, session) => { queueMicrotask(() => { void activateUser(session?.user || null); }); });
  client.auth.getSession().then(({ data, error }) => {
    if (error) setStatus('로그인 확인 실패', 'DB 연결을 확인하고 다시 열어 주세요.');
    else void activateUser(data.session?.user || null);
  });
}

function showOfflineCache() {
  if (!currentUser) {
    let userId = '';
    try { userId = localStorage.getItem(LAST_USER_KEY) || ''; } catch {}
    if (userId) {
      let email = '';
      try { email = localStorage.getItem(LAST_EMAIL_KEY) || ''; } catch {}
      currentUser = { id: userId, email };
      activeStorageKey = `${USER_KEY}${userId}`;
      state = readState(activeStorageKey) || initialState();
    }
  }
  if (currentUser) {
    setStatus('오프라인 · 기기 저장', '브라우저의 저장 기록을 표시하고 있습니다. 연결되면 DB로 동기화합니다.');
    render();
  } else {
    setStatus('DB 연결 대기', '로그인은 온라인에서 시작할 수 있어요.');
    updateAuthUI();
  }
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!client) return;
  const button = $('#login-form button');
  button.disabled = true;
  const { error } = await client.auth.signInWithOtp({
    email: $('#login-email').value.trim(),
    options: { emailRedirectTo: `${location.origin}${location.pathname}` },
  });
  button.disabled = false;
  if (error) setStatus('로그인 링크 전송 실패', '이메일 주소와 Supabase 이메일 설정을 확인해 주세요.');
  else setStatus('이메일 확인 필요', '로그인 링크를 보냈어요. 이메일에서 링크를 열어 주세요.');
});

$('#sign-out').addEventListener('click', async () => {
  if (!client) return;
  await client.auth.signOut();
  try { localStorage.removeItem(LAST_USER_KEY); } catch {}
});

budgetInput.addEventListener('change', () => {
  const value = Number(budgetInput.value);
  if (!Number.isSafeInteger(value) || value < 0) { budgetInput.value = state.budget || ''; return; }
  const previous = state.budget;
  state.budget = value;
  state.settingsPending = true;
  if (!save()) state.budget = previous;
  render();
  void syncPending();
});

rateInput.addEventListener('change', () => {
  const value = Number(rateInput.value);
  if (!Number.isFinite(value) || value <= 0 || value > 1e6) { rateInput.value = state.rate; return; }
  const previous = state.rate;
  state.rate = value;
  state.settingsPending = true;
  if (!save()) state.rate = previous;
  render();
  void syncPending();
});

currencyInput.addEventListener('change', () => {
  $('#currency-mark').textContent = currencyInput.value === 'EGP' ? 'E£' : '₩';
  amountInput.step = currencyInput.value === 'EGP' ? '0.01' : '1';
  amountInput.min = amountInput.step; // min 이 0.01 로 남으면 step 1 과 어긋나 원화 정수가 모두 막힙니다.
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!currentUser) return;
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
    won: converted, createdAt: Date.now(), synced: false,
  };
  if (!expense.date) { $('#form-message').textContent = '날짜를 선택해 주세요.'; return; }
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
  amountInput.min = '0.01';
  $('#form-message').textContent = '';
  render();
  void syncPending();
});

function removeExpense(expense) {
  if (!window.confirm('이 지출 기록을 삭제할까요?')) return;
  const previous = state.expenses;
  state.expenses = previous.filter((item) => item.id !== expense.id);
  if (expense.synced) state.deletedIds.push(expense.id);
  if (!save()) { state.expenses = previous; state.deletedIds = state.deletedIds.filter((id) => id !== expense.id); }
  render();
  void syncPending();
}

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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

window.addEventListener('online', () => { if (!client) initializeClient(); else if (currentUser) void syncPending(); });
$('#date').value = today();
render();
initializeClient();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

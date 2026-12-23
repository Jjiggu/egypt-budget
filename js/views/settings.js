import { button, confirmSheet, el, field, formatWon, icon, iconButton, openSheet, toast } from '../ui.js';
import { tripPatch } from '../logic/home.js';
import { makeBackup, readBackup } from '../logic/sync.js';

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = el('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function mount(root, ctx) {
  const { store } = ctx;
  let touched = false;
  let filled = {}; // 폼을 채운 때의 값
  const input = (props) => el('input', props);
  const controls = {
    title: input({ type: 'text', maxLength: 40 }),
    startDate: input({ type: 'date' }), endDate: input({ type: 'date' }),
    budget: input({ type: 'number', inputMode: 'numeric', min: '0', step: '1', placeholder: '0' }),
    EGP: input({ type: 'number', inputMode: 'decimal', min: '0', step: 'any' }),
    USD: input({ type: 'number', inputMode: 'decimal', min: '0', step: 'any' }),
  };
  const budgetHint = el('p', { className: 'muted num settings-wide' });
  const error = el('p', { className: 'form-error', attrs: { role: 'alert' } });
  const save = button('저장', { type: 'submit' });
  const form = el('form', { className: 'card', noValidate: true, onsubmit: submit, oninput: () => { touched = true; hint(); save.disabled = false; } },
    el('div', { className: 'fields' },
      field('여행 제목', controls.title, { wide: true }), field('떠나는 날', controls.startDate), field('돌아오는 날', controls.endDate),
      field('예산', controls.budget, { hint: '원', wide: true }), budgetHint,
      field('파운드', controls.EGP, { hint: 'E£1에 몇 원' }), field('달러', controls.USD, { hint: '$1에 몇 원' }),
      el('p', { className: 'muted settings-wide', textContent: '환율을 바꿔도 이미 적은 지출은 그대로예요.' })),
    error, save);

  function hint() { const value = Number(controls.budget.value); budgetHint.textContent = value > 0 ? formatWon(value) : '정하지 않으면 쓴 돈만 보여 드려요.'; }
  const read = () => Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value]));
  function fill({ title, startDate, endDate, budget, rates }) {
    const values = { title, startDate: startDate || '', endDate: endDate || '', budget: budget || '', ...rates };
    for (const [key, control] of Object.entries(controls)) control.value = values[key];
    filled = read();
    hint(); save.disabled = true;
  }
  function submit(event) {
    event.preventDefault();
    const values = read(), { startDate, endDate } = values;
    const result = Boolean(startDate) !== Boolean(endDate) ? { ok: false, errors: { [startDate ? 'endDate' : 'startDate']: '떠나는 날과 돌아오는 날을 함께 정해 주세요.' } }
      : store.setTrip(tripPatch(filled, values));
    const errors = result.errors || {};
    for (const [key, control] of Object.entries(controls)) {
      if (errors[key] || (errors.rates && 'EGP USD'.includes(key) && !(control.value > 0 && control.value <= 1e6))) control.setAttribute('aria-invalid', 'true'); else control.removeAttribute('aria-invalid');
    }
    error.textContent = result.ok ? '' : Object.values(errors)[0];
    if (!result.ok) { form.querySelector('[aria-invalid]')?.focus(); return; }
    touched = false;
    fill(result.item);
    toast('저장했어요.');
  }

  // ── 계정과 동기화 ──
  const syncText = el('p', { className: 'settings-sync', attrs: { role: 'status' } });
  const mail = el('p', { className: 'muted' });
  const small = (kind) => `btn btn-${kind} btn-small`;
  const retry = button('지금 동기화', { className: small('ghost'), onclick: () => store.refresh() });
  const login = button('다시 로그인', { className: small('primary'), onclick: () => ctx.nav('login') });
  const logout = button('로그아웃', { className: small('ghost'), onclick: async () => {
    const { pending } = store.get().sync;
    if (await confirmSheet({ title: '로그아웃할까요?', confirmLabel: '로그아웃',
      message: pending ? `아직 서버에 올리지 않은 변경이 ${pending}건 있어요. 이 기기에 남겨 두었다가 같은 메일로 다시 로그인하면 올려요. 되도록 연결된 뒤에 로그아웃해 주세요.` : '이 기기에서 기록이 사라지고, 다시 로그인하면 돌아와요.' })) store.signOut();
  } });

  // ── 백업 ──
  const file = input({ type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const [picked] = file.files;
    if (!picked) return;
    const text = await picked.text().catch(() => '');
    file.value = '';
    preview(readBackup(text, store.get().trip));
  } });
  function preview({ error: problem, data, skipped, summary }) {
    if (problem) { toast(problem); return; }
    const sheet = openSheet({
      title: '이 기록을 가져올까요?',
      body: [el('p', { className: 'settings-import', textContent: summary }), el('p', { className: 'sheet-message', textContent: `같은 기록은 파일 내용으로 바뀌고, 나머지 기록은 그대로 있어요.${skipped ? ` 형식이 맞지 않는 ${skipped}건은 빼고 가져와요.` : ''}` })],
      footer: [button('취소', { kind: 'ghost', onclick: () => sheet.close() }), button('가져오기', { onclick: () => {
        const result = store.importBackup(data);
        sheet.close();
        toast(result.ok ? `가져왔어요: ${summary}` : Object.values(result.errors)[0]);
      } })],
    });
  }
  const action = (iconName, title, detail, onclick) => el('li', {}, el('button', { type: 'button', className: 'app-row', onclick }, icon(iconName, 24), el('span', {}, title, el('small', { textContent: detail }))));
  const old = store.oldRecords?.(); // dev.html 의 예시 저장소에는 없습니다
  const section = (title, ...children) => el('section', { className: 'section' }, el('div', { className: 'section-head' }, el('h2', { textContent: title })), ...children);

  root.append(el('div', { className: 'page settings' },
    el('header', { className: 'page-head' }, iconButton('back', '더보기로 돌아가기', { onclick: () => ctx.nav('more') }), el('h1', { textContent: '설정' })),
    form,
    section('계정과 동기화', el('div', { className: 'card' }, syncText, mail, el('div', { className: 'settings-actions' }, login, retry, logout))),
    section('백업', el('ul', { className: 'card app-rows' },
      action('down', '파일로 내보내기', '일정, 지출, 저장한 장소, 준비물 전부', () => { download(JSON.stringify(makeBackup(store.get()), null, 2), `egypt-trip-${ctx.today()}.json`); toast('백업 파일을 만들었어요.'); }),
      action('list', '파일에서 가져오기', '가져오기 전에 내용을 먼저 보여 드려요', () => file.click()),
      old && action('info', '옮기지 못한 예전 기록 받기', '형식이 맞지 않아 새 앱에 넣지 못한 기록이 있어요', () => download(old, 'egypt-trip-old.json'))), file)));

  function update(state) {
    if (!state.user) return;
    if (!touched) fill(state.trip);
    syncText.textContent = state.sync.message;
    syncText.classList.toggle('settings-bad', ['error', 'auth'].includes(state.sync.state));
    mail.textContent = state.user.email;
    login.hidden = state.sync.state !== 'auth';
    retry.hidden = state.sync.state === 'auth';
    retry.disabled = state.sync.state === 'syncing';
  }
  update(store.get());
  return { update };
}

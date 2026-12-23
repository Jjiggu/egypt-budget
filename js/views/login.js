import { readLogin } from '../logic/sync.js';
import { button, el, field } from '../ui.js';

const SCENE = new URL('../../icons/nile.svg', import.meta.url).href;

const MAIL = 'egypt-trip-v2:mail'; // 메일 앱에 다녀오는 사이 화면이 새로 열려도 코드를 넣을 수 있게, 보낸 주소를 이 창에만 잠깐 기억합니다

function problem(error) {
  if (error.code === 'otp_expired' || error.status === 403) return '이미 쓴 링크거나 시간이 지났어요. 메일을 다시 받아 주세요.';
  if (error.status === 429) return '메일을 너무 자주 보냈어요. 잠시 뒤에 다시 시도해 주세요.';
  if (!error.status || error.status >= 500) return '연결되지 않았어요. 인터넷을 확인하고 다시 시도해 주세요.';
  return '메일 주소를 확인하고 다시 시도해 주세요.';
}
const remember = (value) => { try { if (value) sessionStorage.setItem(MAIL, value); else sessionStorage.removeItem(MAIL); } catch { /* 기억하지 않아도 됩니다 */ } };
const remembered = () => { try { return sessionStorage.getItem(MAIL) || ''; } catch { return ''; } };

export function mount(root, ctx) {
  const { store } = ctx;
  let sentTo = remembered();
  let step = '';
  const body = el('div', { className: 'login-body' });
  root.append(el('div', { className: 'page login' }, el('div', { className: 'login-scene' }, el('img', { src: SCENE, alt: '' })), body));

  // 버튼을 잠그고 일을 한 뒤, 실패하면 이유를 보여 줍니다.
  async function run(form, submit, work) {
    const error = form.querySelector('.form-error');
    error.textContent = '';
    submit.disabled = true;
    const result = await work().catch(() => ({ error: { status: 0 } }));
    submit.disabled = false;
    if (result.error) error.textContent = problem(result.error);
    return !result.error;
  }
  const errorLine = () => el('p', { className: 'form-error', attrs: { role: 'alert' } });

  function drawEmail() {
    const known = store.get().user?.email || sentTo;
    const email = el('input', { type: 'email', name: 'email', autocomplete: 'email', inputMode: 'email', required: true, value: known });
    const submit = button('로그인 메일 받기', { type: 'submit' });
    const form = el('form', { onsubmit: async (event) => {
      event.preventDefault();
      const address = email.value.trim();
      if (!await run(form, submit, () => store.sendCode(address))) return;
      sentTo = address; remember(address); draw('code');
    } }, field('이메일', email), errorLine(), submit);
    body.replaceChildren(...[
      el('h1', { textContent: store.get().user ? '다시 로그인해 주세요' : '이집트 여행을 한곳에서' }),
      el('p', { textContent: store.get().user ? '기록은 이 기기에 그대로 있어요. 로그인하면 이어서 올려요.' : '일정과 예약, 쓴 돈을 바로 꺼내 봐요. 비밀번호 없이 메일로 로그인해요.' }),
      form,
      store.get().user && el('div', { className: 'login-links' }, el('button', { type: 'button', className: 'text-btn', textContent: '나중에 하기', onclick: () => ctx.nav('home') })),
    ].filter(Boolean));
  }

  function drawCode() {
    const code = el('input', { type: 'text', name: 'code', autocomplete: 'one-time-code', autocapitalize: 'off', spellcheck: false, required: true });
    const submit = button('로그인', { type: 'submit' });
    const form = el('form', { className: 'login-code', onsubmit: async (event) => {
      event.preventDefault();
      const login = readLogin(code.value);
      if (!login) { form.querySelector('.form-error').textContent = '메일 속 링크를 길게 눌러 복사한 뒤 그대로 붙여 넣어 주세요.'; return; }
      if (await run(form, submit, () => store.verifyLogin(sentTo, login))) remember('');
    } }, field('메일 속 링크', code, { hint: '길게 눌러 복사' }), errorLine(), submit);
    const resend = el('button', { type: 'button', className: 'text-btn', textContent: '메일 다시 받기', onclick: async () => {
      if (await run(form, resend, () => store.sendCode(sentTo))) form.querySelector('.form-error').textContent = '메일을 다시 보냈어요.';
    } });
    body.replaceChildren(
      el('h1', { textContent: '메일을 확인해 주세요' }),
      el('p', { textContent: `${sentTo} 로 보냈어요. 메일 속 링크를 누르면 로그인돼요. 홈 화면에 추가한 앱이라면 링크를 누르지 말고, 복사해서 아래에 붙여 넣어 주세요.` }),
      form,
      el('div', { className: 'login-links' }, resend, el('button', { type: 'button', className: 'text-btn', textContent: '다른 메일로 받기', onclick: () => { remember(''); sentTo = ''; draw('email'); } })));
    code.focus({ preventScroll: true });
  }

  function drawChecking() {
    body.replaceChildren(el('h1', { textContent: '로그인을 확인하고 있어요' }), el('p', { attrs: { role: 'status' }, textContent: '잠시만 기다려 주세요.' }));
  }
  function drawOffline() {
    body.replaceChildren(el('h1', { textContent: '로그인을 마치지 못했어요' }), el('p', { textContent: '인터넷에 연결한 뒤 다시 시도해 주세요. 받은 링크는 다시 누르지 않아도 돼요.' }), button('다시 시도', { onclick: () => store.start() }));
  }

  function draw(next) {
    if (step === next) return;
    step = next;
    ({ email: drawEmail, code: drawCode, checking: drawChecking, offline: drawOffline })[next]();
  }
  // 링크로 돌아온 토큰이 주소에 남아 있으면 확인하는 중입니다.
  function update({ user, auth }) {
    const pending = location.hash.includes('access_token=');
    if (pending) draw(auth === 'checking' || (user && !store.connected() && navigator.onLine) ? 'checking' : 'offline');
    else if (auth === 'checking') draw('checking');
    else if (step !== 'email' && step !== 'code') draw(sentTo ? 'code' : 'email');
  }
  update(store.get());
  return { update };
}

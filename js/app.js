// 앱의 뼈대: 로그인 여부, 하단 탭, 주소(#/…)에 맞는 화면 열기.
import { button, el, emptyState, icon, toast } from './ui.js';
import { authReturn, parseRoute, routeHash } from './logic/sync.js';
import { createStore } from './store.js';
import { warmViewer } from './views/file-viewer.js';
// 화면을 모두 처음에 불러옵니다. 온라인에서 앱을 열기만 해도 오프라인용 캐시에 전체 화면이 들어가고, 쓰는 도중 다른 버전이 섞이지 않습니다.
import * as home from './views/home.js';
import * as plan from './views/plan.js';
import * as money from './views/money.js';
import * as places from './views/places.js';
import * as more from './views/more.js';
import * as files from './views/files.js';
import * as checks from './views/checks.js';
import * as guide from './views/guide.js';
import * as settings from './views/settings.js';
import * as login from './views/login.js';

const VIEWS = { home, plan, money, places, more, files, checks, guide, settings, login };

const TABS = [['home', '홈', 'home'], ['plan', '일정', 'calendar'], ['money', '가계부', 'wallet'], ['places', '장소', 'compass'], ['more', '더보기', 'more']];
const TITLES = { home: '홈', plan: '일정', money: '가계부', places: '장소', more: '더보기', files: '예약 서류', checks: '준비물', guide: '여행 정보', settings: '설정', login: '로그인' };
const UNDER_MORE = ['files', 'checks', 'guide', 'settings', 'login'];

const root = document.querySelector('#view');
const tabbar = document.querySelector('#tabbar');
const store = createStore();
const today = () => new Date().toLocaleDateString('sv-SE');
const ctx = { store, today, nav };
const scrolls = new Map(); // 화면 주소 → 스크롤 위치
let shown = null; // { key, hash, view }
let opened = false;
let shownDay = today();

// 로그인 링크로 돌아온 주소. 실패한 링크는 SDK 에 넘기지 않고 지웁니다(SDK 는 실패 링크를 보면 살아 있던 로그인까지 지웁니다).
const returned = authReturn(location.hash);
let finishing = returned?.error === '';
if (returned?.error) history.replaceState(null, '', location.pathname);

function nav(path, params) {
  const hash = routeHash(path, params);
  if (location.hash === hash) show(true); else location.hash = hash;
}

const links = TABS.map(([path, label, iconName]) => el('a', { href: `#/${path}`, onclick: (event) => {
  if (parseRoute(location.hash).path !== path) return;
  event.preventDefault();
  scrollTo({ top: 0, behavior: 'smooth' });
} }, icon(iconName, 24), el('span', { textContent: label })));
tabbar.append(el('div', {}, links));

function clear() {
  if (!shown) return;
  scrolls.set(shown.hash, scrollY);
  try { shown.view?.destroy?.(); } catch (error) { console.error(error); }
  shown = null;
}

function show(again = false) {
  const { user, auth } = store.get();
  const route = parseRoute(location.hash);
  const path = finishing || !user ? 'login' : route.path;
  const signedIn = Boolean(user) && !finishing;
  if (!finishing && user && path === 'login' && auth === 'in') { location.replace('#/home'); return; }
  // 로그인 화면은 계정·확인 상태가 바뀌어도 같은 화면입니다(적던 코드를 지우지 않음).
  const key = path === 'login' ? 'login' : `${user.id}|${location.hash || '#/home'}`;
  if (shown?.key === key && !again) return;
  clear();
  tabbar.hidden = !signedIn;
  document.title = path === 'home' ? '이집트 여행' : `${TITLES[path]} · 이집트 여행`;
  links.forEach((link, index) => {
    const tab = UNDER_MORE.includes(path) ? 'more' : path;
    if (TABS[index][0] === tab) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  const next = { key, hash: location.hash, view: null };
  shown = next;
  root.replaceChildren();
  try {
    next.view = VIEWS[path].mount(root, ctx, route.params);
  } catch (error) {
    console.error('화면을 열지 못함', path, error);
    next.key = null;
    root.replaceChildren(el('div', { className: 'page app-message' }, emptyState('cloud', '화면을 열지 못했어요', '기록은 그대로 있어요. 다시 시도해 주세요.', button('다시 시도', { onclick: () => show(true) }))));
  }
  if (opened) root.focus({ preventScroll: true }); // 처음 여는 화면에서는 초점을 옮기지 않습니다
  opened = true;
  scrollTo(0, scrolls.get(next.hash) || 0);
}

store.subscribe((state) => {
  if (finishing && state.auth !== 'checking') endReturn(state);
  const loggedIn = Boolean(state.user) && !finishing;
  if (loggedIn === tabbar.hidden) show();
  else if (shown?.key && loggedIn && shown.key !== 'login' && !shown.key.startsWith(`${state.user.id}|`)) show();
  else if (shown?.key === 'login' && loggedIn && state.auth === 'in') show();
  try { shown?.view?.update(state); } catch (error) { console.error('화면 갱신 실패', error); }
});

// 로그인 링크 처리가 끝났습니다. 주소에 남은 토큰을 지웁니다. SDK 를 못 불러왔으면 토큰을 남겨 두고 다시 시도할 수 있게 합니다.
function endReturn(state) {
  if (!store.connected()) return;
  finishing = false;
  history.replaceState(null, '', `${location.pathname}#/home`);
  if (state.auth !== 'in') toast('로그인 링크를 확인하지 못했어요. 메일을 새로 받아 주세요.');
}

addEventListener('hashchange', () => { if (!finishing) show(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || shownDay === today()) return;
  shownDay = today(); // 밤사이 날짜가 바뀌었으면 «오늘» 을 다시 그립니다
  shown?.view?.update(store.get());
});
history.scrollRestoration = 'manual';
store.start();
show();
if (returned?.error) toast(returned.error);

// 이번에 받은 파일로 앱이 끝까지 열렸으니, 다음 오프라인 때 이 한 벌을 쓰라고 서비스 워커에 알립니다.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  addEventListener('load', () => store.ready().then(() => setTimeout(() => navigator.serviceWorker.controller?.postMessage('ready'), 1000)));
}

// 붙인 PDF 가 있으면 뷰어도 미리 받아 두어 오프라인에서 열리게 합니다(앱을 여는 일이 끝난 뒤 한 번).
let warmed = false;
store.subscribe(({ plans }) => {
  if (warmed || !navigator.onLine || !plans.some(({ files }) => files?.some(({ type }) => type === 'application/pdf'))) return;
  warmed = true;
  setTimeout(() => warmViewer().catch(() => { warmed = false; }), 4000);
});

// 앱의 저장소. 모든 변경은 먼저 이 기기(localStorage)에 저장하고, 서버(Supabase)에는 뒤에서 올립니다.
import { DEFAULT_TRIP, NORMALIZERS, normalizeTrip } from './model.js';
import {
  COLLECTIONS, TABLES, applyBackup, describeSync, emptyDoc, markDone, mergeRemote, migrateLegacy, parseDoc, pendingCount, pendingJobs,
  putItem, readRows, removeItem, resultKind, setTripValues, stillPending, tripFromRow, tripToRow,
} from './logic/sync.js';
import { fileProblem, sniffType } from './logic/files.js';
import { fetchFile, forgetFiles, heldBlob, heldFiles, holdFile, syncFiles } from './files.js';
import { newId } from './ui.js';

const SDK = new URL('../vendor/supabase/supabase.js', import.meta.url).href;
const DOC = 'egypt-trip-v2:user:';
const MOVED = 'egypt-trip-v2:moved:'; // 옮긴 옛 자료의 사본과 못 옮긴 수
const OLD = 'egypt-trip-wallet-v1';
const OLD_USER = `${OLD}:user:`;
const LAST_USER = `${OLD}:last-user`;
const LAST_EMAIL = `${OLD}:last-email`;
const NO_SPACE = { ok: false, errors: { form: '이 기기에 저장하지 못했어요. 저장 공간을 확인해 주세요.' } };
const PAGE = 1000;
const TIMEOUT = 20000;
const FILE_TIMEOUT = 180000; // 현지의 느린 연결에서 파일 하나를 올리고 받을 시간
const RETRY = 30000;

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const drop = (key) => { try { localStorage.removeItem(key); } catch { /* 저장소를 못 쓰는 브라우저 */ } };
const write = (key, value) => { try { localStorage.setItem(key, value); return localStorage.getItem(key) === value; } catch { return false; } };

function timedFetch(url, init = {}) {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), String(url?.url || url).includes('/storage/v1/') ? FILE_TIMEOUT : TIMEOUT);
  init.signal?.addEventListener('abort', () => control.abort(), { once: true });
  return fetch(url, { ...init, signal: control.signal }).finally(() => clearTimeout(timer));
}

function loadSdk() {
  if (window.supabase?.createClient) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: SDK, onload: resolve, onerror: () => { script.remove(); reject(new Error('SDK')); } });
    document.head.append(script);
  });
}

export function createStore() {
  const config = window.EGYPT_SUPABASE_CONFIG;
  const sessionKey = `sb-${new URL(config.url).hostname.split('.')[0]}-auth-token`;
  let user = null;
  let doc = emptyDoc();
  let client = null;
  let starting = null;
  let connecting = false;
  let auth = 'checking'; // 'checking' | 'out' | 'in' | 'expired'(기록은 보이지만 다시 로그인해야 올라감)
  let running = false, again = false, againPull = false;
  let failed = [], unread = false, retryTimer = 0;
  let files = {}; // 붙인 파일의 상태 { id: 'ready' | 'waiting'(아직 안 올림) | 'failed' | 'missing' }
  let state;
  const listeners = new Set();

  function emit() {
    const attached = doc.plans.flatMap((plan) => plan.files || []).map(({ id }) => files[id]);
    const uploads = attached.filter((value) => value === 'waiting').length, refused = attached.filter((value) => value === 'failed').length;
    const sync = describeSync(doc, { online: navigator.onLine, busy: running, expired: auth === 'expired', failed, unread, uploads, refused });
    state = { user, auth, sync, files, trip: doc.trip, plans: doc.plans, expenses: doc.expenses, extras: doc.extras, saved: doc.saved, checks: doc.checks };
    listeners.forEach((fn) => fn(state));
  }

  // 다른 탭이 바꾼 것을 덮지 않도록 늘 저장된 최신 문서에 얹습니다.
  function commit(change) {
    const next = change(parseDoc(read(DOC + user.id)) || doc);
    if (!write(DOC + user.id, JSON.stringify(next))) return false;
    doc = next;
    return true;
  }

  // 예전 앱의 저장 자료를 새 형식으로 옮깁니다. 되돌릴 수 있게 옛 자료는 지우지 않고, 어디까지 옮겼는지만 따로 적습니다.
  function openDoc(id) {
    const current = parseDoc(read(DOC + id));
    const own = read(OLD_USER + id), shared = read(OLD);
    const seen = (key) => { try { return JSON.parse(read(MOVED + key))?.raw; } catch { return null; } };
    // 로그인 전 기록은 한 번만, 처음 로그인한 사람에게 옮깁니다. 계정 자료가 있으면 그 안에 이미 들어 있습니다.
    const anonymous = own === null && !current && shared !== null && seen('anonymous') !== shared;
    const old = own !== null && seen(id) !== own ? own : anonymous ? shared : null;
    if (shared !== null) write(`${MOVED}anonymous`, JSON.stringify({ raw: shared }));
    if (old === null) return current || emptyDoc();
    const moved = migrateLegacy(old, { current, anonymous });
    const next = moved?.doc || current || emptyDoc();
    if (write(DOC + id, JSON.stringify(next))) write(MOVED + id, JSON.stringify({ raw: old, lost: moved ? moved.lost : 1 }));
    else if (anonymous) drop(`${MOVED}anonymous`);
    return next;
  }

  function open(next) {
    if (user?.id === next.id) { user = next; return; }
    user = next;
    failed = []; unread = false; files = {};
    doc = openDoc(next.id);
    loadHeld(next.id);
    write(LAST_USER, next.id);
    write(LAST_EMAIL, next.email);
  }

  const setFiles = (patch) => { files = { ...files, ...patch }; emit(); };
  async function loadHeld(uid) {
    try {
      const held = await heldFiles(uid);
      if (user?.id === uid) setFiles(Object.fromEntries(Object.entries(held).map(([id, waiting]) => [id, waiting ? 'waiting' : 'ready'])));
    } catch (error) { console.error('첨부 파일을 읽지 못함', error); }
  }
  // 파일은 크고 느려서 기록 동기화와 따로 돕니다. 한 탭만 하고, 도는 사이 새로 붙인 것은 끝난 뒤 한 번 더 합니다.
  let moving = false, moveAgain = false;
  async function moveFiles() {
    if (moving) { moveAgain = true; return; }
    if (!user || !doc.plans.some((plan) => plan.files?.length) && !Object.keys(files).length) return;
    moving = true;
    const uid = user.id;
    const work = () => syncFiles(client, uid, doc.plans, setFiles, () => user?.id === uid);
    let kind = 'retry';
    try { kind = await (navigator.locks ? navigator.locks.request('egypt-trip-files', work) : work()); } catch (error) { console.error('첨부 파일 동기화 실패', error); }
    moving = false;
    if (moveAgain) { moveAgain = false; moveFiles(); return; }
    if (kind === 'retry' && user?.id === uid) { clearTimeout(retryTimer); retryTimer = setTimeout(() => sync(true), RETRY); }
  }

  function close() {
    user = null; doc = emptyDoc(); auth = 'out'; failed = []; unread = false; files = {};
    clearTimeout(retryTimer);
    emit();
  }

  function onSession(session) {
    if (session?.user) {
      open({ id: session.user.id, email: session.user.email || '' });
      auth = 'in';
      emit();
      sync(true);
    } else if (read(LAST_USER) && user) {
      auth = 'expired';
      emit();
    } else close();
  }

  // 로그인 확인. 링크로 돌아온 경우 주소의 토큰은 SDK 가 읽습니다.
  async function connect() {
    if (client) return;
    await loadSdk();
    if (client) return;
    connecting = true;
    client = window.supabase.createClient(config.url, config.publishableKey, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }, global: { fetch: timedFetch } });
    const { data, error } = await client.auth.getSession();
    connecting = false;
    // 연결이 나빠 토큰을 새로 받지 못한 것은 로그아웃이 아닙니다.
    if (data?.session || !error || !isNetwork(error)) onSession(data?.session);
    else { auth = user ? 'in' : 'out'; emit(); }
    client.auth.onAuthStateChange((event, session) => {
      // SDK 안에서 바로 다시 부르면 멈출 수 있어 한 박자 뒤에 처리합니다.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') setTimeout(() => {
        if (event !== 'SIGNED_OUT' && user?.id === session?.user?.id && auth === 'in') return;
        onSession(session);
      });
    });
  }
  const isNetwork = (error) => error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500;

  function start() {
    const id = read(LAST_USER);
    if (id) { open({ id, email: read(LAST_EMAIL) || '' }); auth = 'in'; }
    else if (!read(sessionKey) && !location.hash.includes('access_token=')) auth = 'out';
    emit();
    starting ||= connect().catch(() => { starting = null; connecting = false; if (!user) auth = 'out'; emit(); });
    navigator.storage?.persist?.().catch(() => {});
    return starting;
  }

  async function pullRows(name, uid) {
    const rows = [];
    // 서버가 한 번에 주는 행 수에 한도가 있어, 남은 수를 보며 id 순으로 끝까지 읽습니다. 덜 읽으면 지워진 것으로 잘못 봅니다.
    for (let last = null; ;) {
      let query = client.from(TABLES[name].table).select('*', { count: 'exact' }).eq('user_id', uid);
      if (last !== null) query = query.gt('id', last);
      const result = await query.order('id', { ascending: true }).limit(PAGE);
      if (result.error) return { result };
      rows.push(...result.data);
      if (!result.data.length || (result.count !== null && result.data.length >= result.count)) return { result, rows: readRows(name, rows) };
      last = result.data.at(-1).id;
    }
  }

  async function pull(uid) {
    const settings = client.from('trip_wallet_settings').select('*').eq('user_id', uid).maybeSingle();
    const [trip, ...lists] = await Promise.all([settings, ...COLLECTIONS.map((name) => pullRows(name, uid))]);
    if (user?.id !== uid) return 'stop';
    const remote = Object.fromEntries(COLLECTIONS.map((name, index) => [name, lists[index].rows]));
    if (!trip.error) remote.trip = tripFromRow(trip.data);
    if (!commit((latest) => mergeRemote(latest, remote))) return 'retry';
    const kinds = [trip, ...lists.map(({ result }) => result)].map(resultKind);
    unread = kinds.some((kind) => kind !== 'ok');
    return kinds.find((kind) => kind === 'auth' || kind === 'retry') || 'ok';
  }

  const send = (job, uid) => {
    const ids = job.entries.map(({ id }) => id);
    if (job.name === 'trip') return client.from('trip_wallet_settings').upsert({ user_id: uid, ...tripToRow(doc.trip, ids), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    const { table, conflict, toRow } = TABLES[job.name];
    if (job.kind === 'delete') return client.from(table).delete().eq('user_id', uid).in('id', ids);
    const items = doc[job.name].filter(({ id }) => ids.includes(id));
    return client.from(table).upsert(items.map((item) => ({ user_id: uid, ...toRow(item) })), { onConflict: conflict });
  };

  async function push(uid) {
    const jobs = pendingJobs(doc);
    failed = [];
    while (jobs.length) {
      doc = parseDoc(read(DOC + uid)) || doc;
      const job = stillPending(doc, jobs.shift());
      if (!job.entries.length) continue;
      const kind = resultKind(await send(job, uid));
      if (user?.id !== uid) return 'stop';
      if (kind === 'retry' || kind === 'auth') return kind;
      if (kind === 'ok') commit((latest) => markDone(latest, job));
      // 묶음이 거절되면 하나씩 다시 보내 문제인 항목만 남깁니다.
      else if (job.entries.length > 1 && job.name !== 'trip') jobs.unshift(...job.entries.map((entry) => ({ ...job, entries: [entry] })));
      else failed.push({ name: job.name, id: job.name === 'trip' ? 'trip' : job.entries[0].id });
    }
    return 'ok';
  }

  async function round(withPull) {
    const uid = user.id;
    const { data, error } = await client.auth.getSession();
    if (user?.id !== uid) return 'stop';
    if (!data?.session) return error && isNetwork(error) ? 'retry' : 'auth';
    if (data.session.user.id !== uid) return 'stop';
    if (withPull) {
      const kind = await pull(uid);
      if (kind !== 'ok') return kind;
    }
    return push(uid);
  }

  async function sync(withPull) {
    clearTimeout(retryTimer);
    if (!client || !user || auth !== 'in' || !navigator.onLine) { emit(); return; }
    if (running) { again = true; againPull ||= withPull; return; }
    running = true;
    emit();
    let kind = 'retry';
    // 여러 탭이 동시에 올리고 읽으면 방금 올린 것을 «서버에 없음» 으로 볼 수 있어 한 탭씩 합니다.
    try { kind = await (navigator.locks ? navigator.locks.request('egypt-trip-sync', () => (user ? round(withPull) : 'stop')) : round(withPull)); }
    catch (error) { console.error('동기화 실패', error); }
    running = false;
    if (kind === 'auth' && user) auth = 'expired';
    if (again) { const next = againPull; again = false; againPull = false; sync(next || kind === 'retry'); return; }
    emit();
    if (kind === 'retry') retryTimer = setTimeout(() => sync(true), RETRY);
    if (kind === 'ok') moveFiles();
  }

  const refresh = () => { if (client) sync(true); else start(); };
  addEventListener('online', refresh);
  addEventListener('offline', emit);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  addEventListener('storage', ({ key }) => {
    if (!user) return;
    if (key === LAST_USER && read(LAST_USER) !== user.id) close();
    else if (key === DOC + user.id) { doc = parseDoc(read(key)) || doc; emit(); }
  });

  function change(fn, item) {
    if (!user) return { ok: false, errors: { form: '로그인한 뒤에 저장할 수 있어요.' } };
    if (!commit(fn)) return NO_SPACE;
    emit();
    sync(false);
    return { ok: true, item };
  }

  state = { user, auth, sync: describeSync(doc), trip: structuredClone(DEFAULT_TRIP), plans: [], expenses: [], extras: [], saved: [], checks: [] };
  return {
    get: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    put(name, input) {
      const { item, errors } = NORMALIZERS[name]({ ...input, createdAt: input.createdAt || doc[name].find(({ id }) => id === input.id)?.createdAt || Date.now() });
      return Object.keys(errors).length ? { ok: false, errors } : change((latest) => putItem(latest, name, item), item);
    },
    // 고른 파일을 일정에 붙입니다. 기기에 먼저 담고 일정에 적으므로 오프라인에서도 됩니다. { added, errors: ['이름: 이유'] }
    async addFiles(planId, picked) {
      const uid = user?.id, errors = [];
      let added = 0;
      for (const file of picked) {
        const plan = doc.plans.find(({ id }) => id === planId);
        if (!plan || user?.id !== uid) break;
        try {
          const type = sniffType(new Uint8Array(await file.slice(0, 1024).arrayBuffer()));
          const problem = fileProblem({ type, size: file.size, count: plan.files?.length || 0 });
          if (problem) { errors.push(`${file.name}: ${problem}`); continue; }
          const id = newId();
          await holdFile(uid, id, file, type, true);
          const latest = doc.plans.find((item) => item.id === planId);
          if (!latest || user?.id !== uid) break;
          files = { ...files, [id]: 'waiting' };
          const result = this.put('plans', { ...latest, files: [...(latest.files || []), { id, name: file.name, type, size: file.size }] });
          if (result.ok) added += 1; else errors.push(`${file.name}: ${Object.values(result.errors)[0]}`);
        } catch (error) { console.error(error); errors.push(`${file.name}: 이 기기에 저장하지 못했어요. 저장 공간을 확인해 주세요.`); }
      }
      return { added, errors };
    },
    // 붙인 파일의 내용. 기기에 없으면 받아 옵니다. 못 열면 null.
    async readFile({ id, type }) {
      const uid = user?.id;
      const held = await heldBlob(uid, id).catch(() => null);
      if (held) return held;
      if (!client || !navigator.onLine) return null;
      const { kind, blob } = await fetchFile(client, uid, id);
      if (kind !== 'ok' || user?.id !== uid) return null;
      await holdFile(uid, id, blob, type, false).then(() => setFiles({ [id]: 'ready' }), () => {});
      return blob;
    },
    remove: (name, id) => change((latest) => removeItem(latest, name, id)),
    setTrip(patch) {
      const { item, errors } = normalizeTrip({ ...doc.trip, ...patch, rates: { ...doc.trip.rates, ...patch.rates } });
      return Object.keys(errors).length ? { ok: false, errors } : change((latest) => setTripValues(latest, item), item);
    },
    // ── 아래는 셸·설정·로그인 화면만 씁니다 ──
    start,
    ready: () => Promise.resolve(starting),
    connected: () => Boolean(client) && !connecting,
    refresh,
    importBackup: (data) => change((latest) => applyBackup(latest, data)),
    // 옮기지 못한 기록이 있으면 옛 자료 원문, 없으면 null
    oldRecords() { try { const moved = JSON.parse(read(MOVED + user.id)); return moved?.lost ? moved.raw : null; } catch { return null; } },
    async sendCode(email) {
      try { await connect(); } catch { return { error: { status: 0 } }; }
      return client.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}${location.pathname}` } });
    },
    verifyLogin: (email, { code, hash }) => client.auth.verifyOtp(hash ? { token_hash: hash, type: 'email' } : { email, token: code, type: 'email' }),
    async signOut() {
      const uid = user.id;
      const kept = pendingCount(doc) > 0 || state.sync.pending > 0;
      drop(LAST_USER); drop(LAST_EMAIL);
      close();
      // 못 올린 변경이 있으면 자료를 남겨 두었다가 같은 계정으로 다시 로그인하면 올립니다.
      if (!kept) { drop(DOC + uid); await forgetFiles(uid).catch(() => {}); }
      const result = client ? await client.auth.signOut({ scope: 'local' }).catch((error) => ({ error })) : { error: true };
      if (result.error) drop(sessionKey); // 오프라인이면 SDK 가 로그인 정보를 지우지 못합니다
    },
  };
}

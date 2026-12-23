// 붙인 파일 보기: 카드의 바로 열기 버튼, 일정 상세의 서류 목록, 전체 화면 뷰어.
import { button, el, field, icon, iconButton, openSheet, toast } from '../ui.js';
import { FILE_TYPES, fileTitle, formatSize } from '../logic/files.js';

const PDFJS = new URL('../../vendor/pdfjs/', import.meta.url).href;
const MAX_PIXELS = 16e6; // 아이폰이 그릴 수 있는 캔버스 크기
const ACCEPT = Object.keys(FILE_TYPES).join(',');
const STATE = { waiting: '아직 이 기기에만 있어요', failed: '서버에 올리지 못했어요', missing: '아직 받지 못했어요' };

async function loadPdfjs() {
  const lib = await import(`${PDFJS}pdf.min.mjs`);
  lib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  return lib;
}
// 오프라인용으로 뷰어와, 글꼴이 들어 있지 않은 한글 PDF 에 흔히 쓰이는 표를 받아 둡니다.
export async function warmViewer() {
  await loadPdfjs();
  for (const path of ['pdf.worker.min.mjs', 'wasm/jbig2.wasm', 'wasm/openjpeg.wasm', 'wasm/qcms_bg.wasm', 'cmaps/UniKS-UCS2-H.bcmap', 'cmaps/KSCms-UHC-H.bcmap', 'cmaps/Adobe-Korea1-UCS2.bcmap']) await (await fetch(PDFJS + path)).arrayBuffer();
}

// 암호가 걸린 PDF. 취소하면 null. password 칸으로 두면 브라우저가 로그인으로 알고 저장하려 해서 일반 칸을 씁니다.
function askPassword(wrong) {
  return new Promise((resolve) => {
    let answer = null;
    const input = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, required: true });
    const form = el('form', { id: 'file-password', onsubmit: (event) => { event.preventDefault(); answer = input.value; sheet.close(); } },
      field('PDF 암호', input, { hint: '생년월일인 경우가 많아요' }), wrong && el('p', { className: 'form-error', textContent: '암호가 맞지 않아요.', attrs: { role: 'alert' } }));
    const sheet = openSheet({ title: '암호가 걸린 파일이에요', body: form, footer: el('button', { type: 'submit', className: 'btn btn-primary', textContent: '열기', attrs: { form: form.id } }), onclose: () => resolve(answer) });
    input.focus();
  });
}

// 화면 가까이 온 쪽만 그리고, 멀어지면 메모리를 비웁니다.
async function drawPdf(blob, root, alive) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: `${PDFJS}cmaps/`, cMapPacked: true, wasmUrl: `${PDFJS}wasm/`, enableXfa: false });
  let cancelled = false;
  task.onPassword = async (answer, reason) => {
    const password = await askPassword(reason === lib.PasswordResponses.INCORRECT_PASSWORD);
    if (password === null) { cancelled = true; task.destroy(); } else answer(password);
  };
  let pdf;
  try { pdf = await task.promise; } catch (error) { if (cancelled) return { cancelled, stop() {} }; throw error; }
  const jobs = new Map();
  async function paint(node) {
    if (jobs.has(node)) return;
    const page = await pdf.getPage(Number(node.dataset.page));
    if (jobs.has(node) || node.dataset.near !== '1' || !alive()) return;
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(node.clientWidth * Math.min(devicePixelRatio, 3) * 1.5 / base.width, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
    const viewport = page.getViewport({ scale });
    const canvas = el('canvas', { width: Math.floor(viewport.width), height: Math.floor(viewport.height), attrs: { role: 'img', 'aria-label': `${node.dataset.page}쪽` } });
    const render = page.render({ canvas, viewport });
    jobs.set(node, { render, canvas });
    try { await render.promise; if (jobs.get(node)?.canvas === canvas) node.replaceChildren(canvas); } catch (error) { if (error.name !== 'RenderingCancelledException') { console.error(error); node.classList.add('file-page-bad'); } }
  }
  function erase(node) {
    const job = jobs.get(node);
    if (!job) return;
    jobs.delete(node);
    job.render.cancel();
    job.canvas.width = job.canvas.height = 0;
    node.replaceChildren();
  }
  const watcher = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    target.dataset.near = isIntersecting ? '1' : '0';
    if (isIntersecting) paint(target).catch(console.error); else erase(target);
  }), { root: root.closest('.file-scroll'), rootMargin: '800px 0px' });
  for (let number = 1; number <= pdf.numPages && alive(); number += 1) {
    const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 });
    const node = el('div', { className: 'file-page', dataset: { page: number } });
    node.style.aspectRatio = `${width} / ${height}`;
    root.append(node);
    watcher.observe(node);
  }
  return { cancelled, stop() { watcher.disconnect(); [...jobs.keys()].forEach(erase); task.destroy(); } };
}

export async function openFile(ctx, file) {
  const pages = el('div', { className: 'file-pages' });
  const message = el('p', { className: 'file-message', textContent: '여는 중이에요', attrs: { role: 'status' } });
  const scroll = el('div', { className: 'file-scroll', tabIndex: 0, attrs: { 'aria-label': file.name } }, message, pages);
  const zoom = iconButton('zoom', '크게 보기', { hidden: true, onclick: () => {
    const wide = node.classList.toggle('is-wide');
    zoom.setAttribute('aria-pressed', String(wide));
  } });
  const share = iconButton('share', '다른 앱으로 열기', { hidden: true });
  const close = iconButton('close', '닫기', { onclick: () => node.close() });
  const node = el('dialog', { className: 'file-viewer', attrs: { 'aria-label': file.name } },
    el('header', { className: 'file-head' }, close, el('strong', { textContent: fileTitle(file.name) }), zoom, share), scroll);
  let drawn = null, url = '';
  node.addEventListener('close', (event) => { if (event.target !== node) return; drawn?.stop(); if (url) URL.revokeObjectURL(url); node.remove(); });
  document.body.append(node);
  node.showModal();

  const blob = await ctx.store.readFile(file).catch(() => null);
  if (!node.open) return;
  if (!blob) { message.textContent = navigator.onLine ? '파일을 받지 못했어요. 파일을 붙인 기기에서 앱을 한 번 열어 올려 주세요.' : '이 기기에 아직 받아 두지 않은 파일이에요. 인터넷에 연결된 뒤 열어 주세요.'; return; }
  const typed = blob.type === file.type ? blob : new Blob([blob], { type: file.type });
  share.hidden = false;
  share.onclick = async () => {
    const copy = new File([typed], file.name, { type: file.type });
    if (navigator.canShare?.({ files: [copy] })) { try { await navigator.share({ files: [copy] }); } catch (error) { if (error.name !== 'AbortError') toast('다른 앱으로 열지 못했어요'); } return; }
    const link = URL.createObjectURL(typed);
    el('a', { href: link, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(link), 60000);
  };
  try {
    if (file.type === 'application/pdf') {
      drawn = await drawPdf(typed, pages, () => node.open);
      if (drawn.cancelled) { node.close(); return; }
      if (!node.open) drawn.stop();
    } else {
      url = URL.createObjectURL(typed);
      const image = el('img', { src: url, alt: fileTitle(file.name) });
      await image.decode();
      pages.append(image);
    }
    message.remove();
    zoom.hidden = false;
  } catch (error) {
    console.error('파일을 그리지 못함', error);
    message.textContent = '여기서는 보여 드리지 못하는 파일이에요. 오른쪽 위 버튼으로 다른 앱에서 열어 보세요.';
  }
}

// 일정 카드에서 한 번에 여는 버튼. 붙인 것이 없으면 false.
export const fileChips = (ctx, { files = [] }) => files.length > 0 && el('div', { className: 'file-chips' }, files.map((file) =>
  el('button', { type: 'button', className: 'file-chip', dataset: { key: `file-${file.id}` }, attrs: { 'aria-label': `${fileTitle(file.name)} 열기` }, onclick: () => openFile(ctx, file) }, icon('file', 18), el('span', { textContent: fileTitle(file.name) }))));

export function fileRow(ctx, file, onremove) {
  const state = ctx.store.get().files?.[file.id];
  return el('li', {}, el('button', { type: 'button', className: 'file-open', dataset: { key: `row-${file.id}` }, onclick: () => openFile(ctx, file) }, icon('file', 22),
    el('span', {}, el('strong', { textContent: fileTitle(file.name) }), el('small', { textContent: [FILE_TYPES[file.type], formatSize(file.size), STATE[state]].filter(Boolean).join(' · ') }))),
  onremove && iconButton('trash', `${fileTitle(file.name)} 빼기`, { onclick: onremove }));
}

// 일정 상세의 «예약 서류». 붙이고, 열고, 뺍니다.
export function fileSection(ctx, plan) {
  const files = plan.files || [];
  const picker = el('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true, onchange: async () => {
    const picked = [...picker.files];
    picker.value = '';
    if (!picked.length) return;
    const { added, errors } = await ctx.store.addFiles(plan.id, picked);
    toast(errors.length ? errors[0] + (errors.length > 1 ? ` 외 ${errors.length - 1}개` : '') : added > 1 ? `${added}개를 붙였어요` : '파일을 붙였어요');
  } });
  const put = (next) => { const latest = ctx.store.get().plans.find(({ id }) => id === plan.id); return latest && ctx.store.put('plans', { ...latest, files: next(latest.files || []) }); };
  const remove = (file) => { if (put((list) => list.filter(({ id }) => id !== file.id))?.ok) toast('파일을 뺐어요', { action: '되돌리기', onaction: () => put((list) => [...list, file]) }); };
  return el('section', { className: 'file-section' },
    el('div', { className: 'file-section-head' }, el('h4', { textContent: '예약 서류' }), button('파일 붙이기', { kind: 'ghost', iconName: 'plus', className: 'btn btn-ghost btn-small', onclick: () => picker.click() })), picker,
    files.length ? el('ul', { className: 'file-list' }, files.map((file) => fileRow(ctx, file, () => remove(file)))) : el('p', { className: 'muted', textContent: '항공권이나 바우처 PDF를 붙여 두면 인터넷 없이도 열 수 있어요' }));
}

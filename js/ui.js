// 화면 부품. 사용자 입력은 textContent 로만 들어갑니다(innerHTML 금지).
import { currencyDigits } from './model.js';

const symbols = { EGP: 'E£', KRW: '₩', USD: '$' };
export const formatWon = (value) => `${value < 0 ? '-' : ''}₩${Math.abs(Math.round(value)).toLocaleString('ko-KR')}`;
export const formatMoney = (amount, currency) => `${symbols[currency]}${amount.toLocaleString('ko-KR', { maximumFractionDigits: currencyDigits(currency) })}`;
export const newId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// el('button', { className, onclick, dataset: {}, attrs: { 'aria-label': '' } }, ...children). null·false·undefined 자식은 건너뜁니다.
export function el(tag, props = {}, ...children) {
  const { attrs = {}, dataset = {}, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined && value !== false) node.setAttribute(key, value === true ? '' : value);
  Object.assign(node.dataset, dataset);
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

// 24x24 선 아이콘. 새 아이콘은 여기에만 추가합니다.
const paths = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  calendar: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  wallet: 'M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7l11-3v3M16 13.5h.01',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  plane: 'M10 13 3 11l1-2 7 .5L14.500 4.500a1.600 1.600 0 0 1 2.700 1.700L15 11.500l1 7-2 1-3-5.500-3 3v2.500l-1.500.5L5 17l-2-1 .5-1.500H6z',
  car: 'M5 11l1.600-4.300A1 1 0 0 1 7.500 6h9a1 1 0 0 1 .9.7L19 11M4 11h16v6H4zM6.500 17v2M17.500 17v2M7.500 14h.01M16.500 14h.01',
  bed: 'M3 18v-5h18v5M3 13V6M21 13v-2a2 2 0 0 0-2-2h-8v4M7 11.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3z',
  camera: 'M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  flag: 'M6 21V4M6 5h11l-2 3.500L17 12H6',
  food: 'M7 3v7M5 3v4a2 2 0 0 0 4 0V3M7 10v11M16 3c-2 1.500-2.500 4-2.500 6.500H16M16 3v18',
  gift: 'M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9c-5 0-5-5-2-5 1.500 0 2 2.500 2 5zM12 9c5 0 5-5 2-5-1.500 0-2 2.500-2 5z',
  coin: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v8M9.500 12h5',
  dot: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  pin: 'M12 21s-7-6.200-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  heart: 'M12 20S4 15 4 9.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15 12 20 12 20z',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.500 10 17l9-10',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M6 9l6 6 6-6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500',
  edit: 'M4 20h4L19 9l-4-4L4 16z', trash: 'M5 7h14M10 4h4M7 7l1 13h8l1-13', link: 'M10 14 20 4M14 4h6v6M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  file: 'M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h6',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  zoom: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500M11 8v6M8 11h6',
  ticket: 'M4 7h16v3.500a1.500 1.500 0 0 0 0 3V17H4v-3.500a1.500 1.500 0 0 0 0-3zM14 7v10',
  list: 'M9 7h11M9 12h11M9 17h11M4.500 7h.01M4.500 12h.01M4.500 17h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  cloud: 'M7 18a4 4 0 0 1-.5-7.970A6 6 0 0 1 18 11.500 3.300 3.300 0 0 1 17.500 18z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500V5M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  phone: 'M6 3h3l1.500 5-2 1.500a12 12 0 0 0 6 6l1.500-2 5 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z',
};
export function icon(name, size = 22) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

export const PLAN_ICON = { 항공: 'plane', 이동: 'car', 숙소: 'bed', 관광: 'camera', 투어: 'flag', 식사: 'food', 기타: 'dot' };
export const STATUS_TONE = { 예약됨: 'good', 미예약: 'bad', '확인 필요': 'warn', '예약 불필요': 'mute' };

export const badge = (label, tone = 'mute') => el('span', { className: `badge badge-${tone}`, textContent: label });
export const button = (label, { kind = 'primary', iconName, ...props } = {}) => el('button', { type: 'button', className: `btn btn-${kind}`, ...props }, iconName && icon(iconName, 18), label);
export const iconButton = (name, label, props = {}) => el('button', { type: 'button', className: 'icon-btn', ...props, attrs: { 'aria-label': label, ...props.attrs } }, icon(name));
export const emptyState = (iconName, title, body, action) => el('div', { className: 'empty' }, el('span', { className: 'empty-icon' }, icon(iconName, 28)), el('strong', { textContent: title }), body && el('p', { textContent: body }), action);
export const externalLink = (href, label, props = {}) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', ...props }, label);
export const mapsUrl = ({ lat, lng, place, title }) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lat != null && lng != null ? `${lat},${lng}` : place || title)}`;

// 라벨이 붙은 입력 칸. hint 는 라벨 옆 작은 글씨.
export const field = (label, control, { hint, wide = false } = {}) => el('label', { className: `field${wide ? ' field-wide' : ''}` }, el('span', { className: 'field-label' }, label, hint && el('small', { textContent: hint })), control);
export const select = (options, props = {}) => el('select', props, options.map((option) => el('option', typeof option === 'string' ? { value: option, textContent: option } : { value: option.value, textContent: option.label })));

// 고르는 칩 묶음(라디오). 돌려준 node.value 로 읽고 씁니다. 바뀌면 onchange(value).
let chipSeq = 0;
export function chips(options, { value, label, onchange } = {}) {
  const name = `chips-${++chipSeq}`;
  const node = el('div', { className: 'chips', attrs: { role: 'radiogroup', 'aria-label': label } }, options.map((option) => {
    const { value: v, label: text, iconName } = typeof option === 'string' ? { value: option, label: option } : option;
    return el('label', { className: 'chip' }, el('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange?.(v) }), el('span', {}, iconName && icon(iconName, 16), text));
  }));
  Object.defineProperty(node, 'value', {
    get: () => node.querySelector('input:checked')?.value ?? '',
    set: (next) => node.querySelectorAll('input').forEach((input) => { input.checked = input.value === next; }),
  });
  return node;
}

// 휴대폰 자판이 시트 아래쪽 저장 버튼을 가리지 않게 자판 높이만큼 올립니다.
function liftAboveKeyboard(node) {
  const view = window.visualViewport;
  if (!view) return () => {};
  const fit = () => {
    const covered = window.innerHeight - view.height - view.offsetTop;
    const open = covered > 100 && view.scale === 1;
    node.style.marginBottom = open ? `${covered}px` : '';
    node.style.maxHeight = open ? `${view.height - 8}px` : '';
  };
  view.addEventListener('resize', fit);
  view.addEventListener('scroll', fit);
  return () => { view.removeEventListener('resize', fit); view.removeEventListener('scroll', fit); };
}

// 아래에서 올라오는 시트. { node, close, setBusy } 를 돌려줍니다. ESC·바깥 누르기·뒤로 밀기 대신 닫기 버튼과 ESC 만 씁니다(입력 손실 방지).
export function openSheet({ title, body, footer, onclose }) {
  const heading = el('h2', { textContent: title, id: `sheet-${++chipSeq}` });
  const closeButton = iconButton('close', '닫기');
  const node = el('dialog', { className: 'sheet', attrs: { 'aria-labelledby': heading.id } }, el('header', { className: 'sheet-head' }, heading, closeButton), el('div', { className: 'sheet-body' }, body), footer && el('footer', { className: 'sheet-foot' }, footer));
  let busy = false;
  const close = () => { if (!busy && node.open) node.close(); };
  closeButton.onclick = close;
  node.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
  node.addEventListener('close', () => { settle(); node.remove(); onclose?.(); });
  document.body.append(node);
  const settle = liftAboveKeyboard(node);
  node.showModal();
  return { node, close, setBusy(next) { busy = next; node.querySelectorAll('button').forEach((item) => { item.disabled = next; }); } };
}

export function confirmSheet({ title, message, confirmLabel = '삭제' }) {
  return new Promise((resolve) => {
    let answer = false;
    const sheet = openSheet({
      title, body: el('p', { className: 'sheet-message', textContent: message }),
      footer: [button('취소', { kind: 'ghost', onclick: () => sheet.close() }), button(confirmLabel, { kind: 'danger', onclick: () => { answer = true; sheet.close(); } })],
      onclose: () => resolve(answer),
    });
  });
}

let toastTimer;
export function toast(message, { action, onaction } = {}) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const node = el('div', { className: 'toast', attrs: { role: 'status' } }, el('span', { textContent: message }), action && el('button', { type: 'button', textContent: action, onclick: () => { node.remove(); onaction(); } }));
  // 열린 시트 위에도 보이도록 최상단 dialog 안에 넣습니다.
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(node);
  toastTimer = setTimeout(() => node.remove(), action ? 6000 : 3000);
}

// Leaflet 지도 하나. 라이브러리는 처음 쓸 때만 불러오고, 타일이 안 와도 핀과 선은 그립니다.
// 모양은 css/plan.css 의 .map-* 에 있습니다.
import { button, el } from './ui.js';

const EGYPT = [[22.3, 28.3], [31.3, 33.9]];
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> 기여자';
const asset = (path) => new URL(`../vendor/leaflet/${path}`, import.meta.url).href;

let loading;
function loadLeaflet() {
  loading ??= new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    const wait = (node) => new Promise((ok, fail) => { node.onload = ok; node.onerror = () => { node.remove(); fail(new Error('지도 파일을 불러오지 못했습니다.')); }; document.head.append(node); });
    Promise.all([
      wait(el('link', { rel: 'stylesheet', href: asset('leaflet.css') })),
      wait(el('script', { src: asset('leaflet.js') })),
    ]).then(() => resolve(window.L), reject);
  }).catch((error) => { loading = undefined; throw error; });
  return loading;
}

// points: [{ id, lat, lng, label, tone?, title? }]. tone 은 nile(기본)·night·sun·mute, rough 는 속이 빈 «대략» 핀, title 은 화면 읽기용 이름입니다.
// setPoints 의 fit 은 true(모든 핀)·false·맞출 핀 배열입니다.
// 손가락 하나는 페이지를 넘기고 둘은 지도를 움직입니다. setFree(true) 나 찍기 모드에서는 하나로도 움직입니다.
export function createMap(root, { onpick } = {}) {
  const canvas = el('div', { className: 'map-canvas' });
  const notice = el('div', { className: 'map-notice', hidden: true, attrs: { role: 'status' } });
  const hint = el('div', { className: 'map-hint', textContent: '두 손가락으로 지도를 움직여요', attrs: { 'aria-hidden': 'true' } });
  const box = el('div', { className: 'map-box' }, canvas, notice, hint);
  root.append(box);

  let L, map, tiles, layer, onpoint;
  let points = [], options = {}, focused = null, free = false, picking = false, dead = false, fitLater = true;
  const markers = new Map();

  const say = (...content) => { notice.replaceChildren(...content); notice.hidden = !content.length; };
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visible = () => canvas.clientWidth > 0 && canvas.clientHeight > 0;

  function applyInput() {
    if (!map) return;
    const open = free || picking || !matchMedia('(pointer: coarse)').matches;
    map.dragging[open ? 'enable' : 'disable']();
    map.scrollWheelZoom[free || picking ? 'enable' : 'disable']();
    box.classList.toggle('is-picking', picking);
  }

  function fit() {
    if (!map) return;
    if (!visible()) { fitLater = true; return; }
    fitLater = false;
    const target = options.fitTo || points;
    // 위쪽은 지도 위에 얹는 버튼 자리를 비웁니다.
    const bounds = target.length ? target.map(({ lat, lng }) => [lat, lng]) : EGYPT;
    map.fitBounds(bounds, { paddingTopLeft: target.length ? [32, 68] : [0, 0], paddingBottomRight: target.length ? [32, 36] : [0, 0], maxZoom: target.every(({ rough }) => rough) ? 11 : 14, animate: false });
  }

  function mark() {
    markers.forEach((marker, id) => {
      const on = id === focused;
      marker.getElement()?.classList.toggle('is-on', on);
      marker.setZIndexOffset(on ? 1000 : 0);
    });
  }

  function draw() {
    if (!map) return;
    layer.clearLayers();
    markers.clear();
    if (options.line && points.length > 1) {
      const path = points.map(({ lat, lng }) => [lat, lng]);
      L.polyline(path, { className: 'map-line-back', interactive: false }).addTo(layer);
      L.polyline(path, { className: 'map-line', interactive: false }).addTo(layer);
    }
    points.forEach((point) => {
      const pin = el('span', { className: `map-pin map-pin-${point.tone || 'nile'}${point.rough ? ' map-pin-rough' : ''}`, textContent: point.label ?? '' });
      const marker = L.marker([point.lat, point.lng], { icon: L.divIcon({ className: 'map-marker', html: pin, iconSize: [44, 44], iconAnchor: [22, 22] }), keyboard: Boolean(onpick), interactive: Boolean(onpick) }).addTo(layer);
      if (onpick) {
        const node = marker.getElement();
        node.setAttribute('aria-label', [point.label, point.title].filter(Boolean).join(' '));
        node.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onpick(point.id); } });
        marker.on('click', () => onpick(point.id));
      }
      markers.set(point.id, marker);
    });
    spread();
    mark();
  }

  // 지금 배율에서 겹치는 번호 핀은 옆으로 밀어 번호가 모두 보이게 합니다.
  function spread() {
    const placed = [];
    for (const { id, lat, lng, label } of points) {
      const node = markers.get(id)?.getElement();
      if (!node || !label) continue;
      const { x, y } = map.latLngToLayerPoint([lat, lng]);
      let shift = 0;
      while (placed.some((spot) => Math.abs(spot.x - x - shift) < 28 && Math.abs(spot.y - y) < 28)) shift += 14;
      placed.push({ x: x + shift, y });
      node.style.marginLeft = `${shift - 22}px`;
    }
  }

  const resize = new ResizeObserver(() => {
    if (!map || !visible()) return;
    map.invalidateSize({ animate: false });
    const at = points.find(({ id }) => id === focused);
    if (fitLater || (!picking && !at)) fit();
    else if (at && !picking) map.setView([at.lat, at.lng], map.getZoom(), { animate: false });
  });

  const online = () => tiles?.redraw();
  let start = null, hintTimer;
  const touchStart = ({ touches }) => { start = touches.length === 1 ? [touches[0].clientX, touches[0].clientY] : null; };
  const touchMove = ({ touches }) => {
    if (!start || touches.length > 1 || !map || map.dragging.enabled()) return;
    const x = Math.abs(touches[0].clientX - start[0]), y = Math.abs(touches[0].clientY - start[1]);
    if (x < 24 || x < y) return; // 위아래는 페이지를 넘기는 중
    start = null;
    hint.classList.add('is-on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove('is-on'), 1400);
  };

  async function begin() {
    say('지도를 여는 중이에요');
    try { L = await loadLeaflet(); } catch {
      if (!dead) say('지도를 불러오지 못했어요', button('다시 시도', { kind: 'ghost', className: 'btn btn-ghost btn-small', onclick: begin }));
      return;
    }
    if (dead) return;
    say();
    map = L.map(canvas, { zoomControl: false, maxZoom: 19, minZoom: 3, zoomSnap: 0.5, fadeAnimation: !calm(), zoomAnimation: !calm(), markerZoomAnimation: !calm() });
    map.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright', zoomInTitle: '확대', zoomOutTitle: '축소' }).addTo(map);
    fit();
    if (fitLater) map.fitBounds(EGYPT, { animate: false });
    tiles = L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT });
    let ok = 0, failed = 0;
    const check = () => (failed > ok ? say('지도 배경을 불러오지 못했어요') : say());
    tiles.on('loading', () => { ok = failed = 0; });
    tiles.on('tileload', () => { ok += 1; check(); });
    tiles.on('tileerror', () => { failed += 1; check(); });
    tiles.addTo(map);
    layer = L.layerGroup().addTo(map);
    map.on('zoomend', spread);
    map.on('click', ({ latlng }) => {
      if (!picking) return;
      const point = latlng.wrap();
      onpoint?.({ lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) });
    });
    applyInput();
    draw();
    if (focused !== null) api.focus(focused);
  }

  const api = {
    setPoints(next, { line = false, fit: refit = true } = {}) {
      points = next;
      options = { line, fitTo: Array.isArray(refit) ? refit : null };
      if (!points.some(({ id }) => id === focused)) focused = null;
      draw();
      if (refit) { focused = null; mark(); fit(); }
    },
    focus(id) {
      focused = id;
      const point = points.find((item) => item.id === id);
      if (!map || !point) return mark();
      mark();
      if (visible()) map.setView([point.lat, point.lng], Math.max(map.getZoom(), point.rough ? 10 : 13), { animate: !calm() });
    },
    setPickMode(on, handler) { picking = on; onpoint = on ? handler : null; applyInput(); },
    setFree(on) { free = on; applyInput(); },
    destroy() {
      dead = true;
      resize.disconnect();
      clearTimeout(hintTimer);
      window.removeEventListener('online', online);
      map?.remove();
      map = null;
      box.remove();
    },
  };
  resize.observe(canvas);
  window.addEventListener('online', online);
  box.addEventListener('touchstart', touchStart, { passive: true });
  box.addEventListener('touchmove', touchMove, { passive: true });
  begin();
  return api;
}

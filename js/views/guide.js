// 여행 정보: 오프라인에서도 보는 한 장. 자료는 js/data/guide.js.
import { GUIDE, GUIDE_CHECKED, NUMBERS, PHRASES } from '../data/guide.js';
import { shortDate } from '../logic/places.js';
import { el, externalLink, icon, iconButton } from '../ui.js';

const ar = (text, className) => el('span', { className, textContent: text, lang: 'ar', dir: 'rtl' });

// 상대방에게 보여 주는 화면. 한 화면을 다 쓰는 큰 아랍 글자입니다.
function showPhrase([meaning, sound, arabic]) {
  const close = iconButton('close', '닫기', { onclick: () => dialog.close() });
  const dialog = el('dialog', { className: 'guide-show', attrs: { 'aria-label': meaning } }, close, ar(arabic, 'guide-show-ar'), el('p', { className: 'guide-show-sound', textContent: sound }), el('p', { textContent: meaning }));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

const phrases = () => el('div', { className: 'guide-phrases' },
  PHRASES.map(({ group, list }) => el('section', {}, el('h4', { textContent: group }), el('ul', {}, list.map((phrase) => el('li', {}, el('button', { type: 'button', onclick: () => showPhrase(phrase) },
    el('span', { className: 'guide-phrase-text' }, el('strong', { textContent: phrase[0] }), el('small', { textContent: phrase[1] })), ar(phrase[2], 'guide-ar'))))))),
  el('section', {}, el('h4', { textContent: '숫자' }), el('ul', { className: 'guide-numbers' }, NUMBERS.map(([number, digit, sound]) => el('li', {}, el('span', { className: 'num', textContent: number }), ar(digit, 'guide-ar'), el('small', { textContent: sound }))))));

const itemCard = (item, withPhrases) => el('article', { className: 'card guide-card' },
  el('h3', { textContent: item.title }),
  item.calls && el('ul', { className: 'guide-calls' }, item.calls.map(([label, number, hours]) => el('li', {}, el('a', { href: `tel:${number.replace(/\s/g, '')}` }, el('span', {}, label, hours && el('small', { textContent: hours })), el('strong', { className: 'num', textContent: number }), icon('phone', 20))))),
  item.rows && el('dl', { className: 'guide-rows num' }, item.rows.map(([label, value]) => el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value })))),
  withPhrases && phrases(),
  item.lines && el('ul', { className: 'guide-lines' }, item.lines.map((line) => el('li', { textContent: line }))),
  item.unsure && el('p', { className: 'guide-unsure' }, el('strong', { textContent: '확인이 필요해요' }), item.unsure),
  el('p', { className: 'guide-sources' }, `${shortDate(GUIDE_CHECKED)} 확인`, item.sources.map(({ label, url }) => externalLink(url, label))));

export function mount(root, ctx, params = {}) {
  const sections = new Map(), links = new Map();
  const nav = el('nav', { className: 'guide-nav', attrs: { 'aria-label': '여행 정보 바로 가기' } }, GUIDE.map(({ id, short, icon: name }) => {
    const link = el('button', { type: 'button', onclick: () => go(id) }, icon(name, 16), short);
    links.set(id, link);
    return link;
  }));
  root.replaceChildren(el('div', { className: 'page guide-page' },
    el('header', { className: 'page-head' }, iconButton('back', '더보기로 돌아가기', { onclick: () => ctx.nav('more') }), el('h1', { textContent: '여행 정보' })),
    nav,
    GUIDE.map((section) => {
      const node = el('section', { className: 'section guide-section', id: `guide-${section.id}`, tabIndex: -1, dataset: { id: section.id } }, el('h2', { textContent: section.title }), section.items.map((item) => itemCard(item, section.phrases)));
      sections.set(section.id, node);
      return node;
    })));

  function mark(id) {
    links.forEach((link, key) => { if (key === id) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current'); });
    const link = links.get(id);
    nav.scrollTo({ left: link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2 });
  }
  function go(id) {
    const node = sections.get(id);
    node.scrollIntoView({ block: 'start' });
    node.focus({ preventScroll: true });
    mark(id);
  }
  // 바로 가기 줄 바로 아래를 지나는 묶음을 표시합니다.
  const spy = new IntersectionObserver((entries) => { const top = entries.find(({ isIntersecting }) => isIntersecting); if (top) mark(top.target.dataset.id); }, { rootMargin: '-90px 0px -80% 0px' });
  sections.forEach((node) => spy.observe(node));
  if (sections.has(params.section)) requestAnimationFrame(() => go(params.section)); else mark(GUIDE[0].id);
  return { update() {}, destroy() { spy.disconnect(); } };
}

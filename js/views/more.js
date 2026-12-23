import { el, icon } from '../ui.js';

export const row = (iconName, title, detail, onclick) => el('li', {}, el('button', { type: 'button', className: 'app-row', dataset: { key: title }, onclick }, icon(iconName, 24), el('span', {}, title, detail && el('small', { textContent: detail })), icon('next', 18)));

export function mount(root, ctx) {
  const list = el('ul', { className: 'card app-rows' });
  root.append(el('div', { className: 'page' }, el('header', { className: 'page-head' }, el('h1', { textContent: '더보기' })), list));
  function update({ checks, plans, sync }) {
    const papers = plans.reduce((sum, { files }) => sum + (files?.length || 0), 0);
    const left = checks.filter(({ done }) => !done).length;
    const focused = document.activeElement?.dataset?.key;
    list.replaceChildren(
      row('file', '예약 서류', papers ? `항공권, 바우처 ${papers}개` : '일정에 붙인 PDF를 모아 봐요', () => ctx.nav('files')),
      row('check', '준비물', !checks.length ? '빠뜨리지 않게 목록을 만들어요' : left ? `${left}개 남았어요` : '모두 챙겼어요', () => ctx.nav('checks')),
      row('info', '여행 정보', '돈, 이동, 예절, 긴급 연락처', () => ctx.nav('guide')),
      row('settings', '설정', sync.state === 'saved' ? '여행 기간, 예산, 환율, 백업' : sync.message, () => ctx.nav('settings')));
    if (focused) [...list.querySelectorAll('[data-key]')].find((node) => node.dataset.key === focused)?.focus({ preventScroll: true });
  }
  update(ctx.store.get());
  return { update };
}

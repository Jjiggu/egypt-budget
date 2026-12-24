// 예약 서류 모아 보기: 일정에 붙인 파일을 날짜순으로.
import { dayLabel } from '../model.js';
import { PLAN_ICON, button, el, emptyState, icon, iconButton } from '../ui.js';
import { plansWithFiles } from '../logic/files.js';
import { fileRow } from './file-viewer.js';

export function mount(root, ctx) {
  const body = el('div', { className: 'files-body' });
  root.append(el('div', { className: 'page files' }, el('header', { className: 'page-head' }, iconButton('back', '더보기로', { onclick: () => ctx.nav('more') }), el('h1', { textContent: '예약 서류' })), body));
  function update({ plans }) {
    const focused = document.activeElement?.dataset?.key;
    const { upcoming, past } = plansWithFiles(plans, ctx.today()); // 여행 중에는 오늘과 앞으로 쓸 서류가 위에 옵니다
    const when = ({ date, time }) => { const { short, weekday } = dayLabel(date, date); return `${short} ${weekday}${time ? ` ${time}` : ''}`; };
    const card = (plan) => el('section', { className: 'card files-plan' },
      el('button', { type: 'button', className: 'files-plan-head', dataset: { key: `plan-${plan.id}` }, onclick: () => ctx.nav('plan', { date: plan.date }) }, icon(PLAN_ICON[plan.category], 20), el('span', {}, el('small', { className: 'num', textContent: when(plan) }), el('strong', { textContent: plan.title })), icon('next', 18)),
      el('ul', { className: 'file-list' }, plan.files.map((file) => fileRow(ctx, file))));
    body.replaceChildren(...(upcoming.length || past.length ? [...upcoming.map(card), past.length > 0 && el('div', { className: 'section section-head' }, el('h2', { textContent: '지난 일정' })), ...past.map(card)].filter(Boolean)
      : [el('div', { className: 'card' }, emptyState('file', '아직 붙인 서류가 없어요', '일정을 열어 «파일 붙이기»를 누르면 여기에 모여요.', button('일정으로 가기', { onclick: () => ctx.nav('plan') })))]));
    if (focused) body.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }
  update(ctx.store.get());
  return { update };
}
